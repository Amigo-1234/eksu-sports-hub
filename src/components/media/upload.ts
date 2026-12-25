"use client";

import { supabaseBrowser } from "@/lib/supabase/browser";
import { supabaseEnv } from "@/lib/supabase/env";
import { fitWithin, MEDIA_FULL_EDGE, MEDIA_THUMB_EDGE, MEDIA_UPLOAD_BUCKET, uploadPath } from "@/lib/media/core";

/*
 * Browser side of photo uploads. Each photo is decoded, resized (longest edge
 * 2048 px + a 640 px thumbnail) and re-encoded as JPEG on a canvas, which also
 * drops EXIF metadata (GPS location, device). The file name is a hash of the
 * original, so the same photo uploaded twice is stored once. Files go straight
 * to Supabase Storage with the contributor's own session; Storage policies
 * check the role, the team folder and the daily limit. Render never sees them.
 */

export interface PreparedPhoto {
  hash: string;
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through (e.g. older Safari) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encode(src: ImageBitmap | HTMLImageElement, w: number, h: number, quality: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot process photos.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The photo could not be compressed."))), "image/jpeg", quality));
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    throw new Error(`${file.name}: only photos (JPEG, PNG, WebP or iPhone HEIC) can be uploaded.`);
  }
  const hash = await sha256Hex(await file.arrayBuffer());
  let img: ImageBitmap | HTMLImageElement;
  try {
    img = await decode(file);
  } catch {
    throw new Error(`${file.name}: this photo could not be opened. On iPhone, choose "Most Compatible" in Camera settings or share it as JPEG.`);
  }
  const w0 = "naturalWidth" in img ? img.naturalWidth : img.width;
  const h0 = "naturalHeight" in img ? img.naturalHeight : img.height;
  if (w0 < 200 || h0 < 200) throw new Error(`${file.name}: the photo is too small (at least 200 × 200 pixels).`);
  const full = fitWithin(w0, h0, MEDIA_FULL_EDGE);
  const small = fitWithin(w0, h0, MEDIA_THUMB_EDGE);
  const [fullBlob, thumbBlob] = [await encode(img, full.width, full.height, 0.85), await encode(img, small.width, small.height, 0.78)];
  if ("close" in img) img.close();
  return { hash, full: fullBlob, thumb: thumbBlob, width: full.width, height: full.height };
}

/** PUT-style upload with progress (fetch has no upload progress). Existing file = already uploaded. */
function send(path: string, blob: Blob, token: string, onProgress: (loaded: number) => void): Promise<void> {
  const env = supabaseEnv();
  if (!env.ok) return Promise.reject(new Error(env.error));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${env.url}/storage/v1/object/${MEDIA_UPLOAD_BUCKET}/${path}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", env.publishableKey);
    xhr.setRequestHeader("Content-Type", "image/jpeg");
    xhr.setRequestHeader("Cache-Control", "max-age=3600");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      // Same content already stored (hash name): treat as done.
      if (xhr.status === 409 || /duplicate|already exists/i.test(xhr.responseText)) return resolve();
      if (xhr.status === 403 || /row-level security|unauthorized/i.test(xhr.responseText)) {
        return reject(new Error("Upload refused. You may have reached today's upload limit, or this team is no longer assigned to you."));
      }
      if (xhr.status === 413) return reject(new Error("The photo is too large after compression."));
      reject(new Error("The upload failed. Check your connection and try again."));
    };
    xhr.onerror = () => reject(new Error("The upload failed. Check your connection and try again."));
    xhr.send(blob);
  });
}

export async function uploadPrepared(p: PreparedPhoto, folder: string, userId: string, onProgress: (fraction: number) => void) {
  const { data } = await supabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session has expired. Sign in again.");
  const path = uploadPath(folder, userId, p.hash);
  const thumb = uploadPath(folder, userId, p.hash, true);
  const total = p.full.size + p.thumb.size;
  await send(thumb, p.thumb, token, (n) => onProgress(n / total));
  await send(path, p.full, token, (n) => onProgress((p.thumb.size + n) / total));
  onProgress(1);
  return { path, thumb };
}
