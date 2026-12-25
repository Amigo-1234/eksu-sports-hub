"use client";

import { MEDIA_MAX_VIDEO_BYTES, MEDIA_MAX_VIDEO_SECONDS, MEDIA_VIDEO_BUCKET, videoUploadPath, type UploadedVideo } from "@/lib/media/core";
import { mp4Problem, readMp4 } from "@/lib/media/mp4";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { supabaseEnv } from "@/lib/supabase/env";
import { sha256Hex } from "./upload";

/*
 * Browser side of an administrator's video upload. The file is checked on the
 * device (format, size, length), then sent straight to Supabase Storage in
 * 6 MB pieces with the TUS protocol: a dropped connection continues where it
 * stopped. Render never sees the file, and nothing is transcoded.
 */

export interface CheckedVideo {
  file: File;
  url: string;
  duration: number;
  width: number;
  height: number;
  /** Frames to choose the cover from; empty when the browser cannot read them. */
  frames: Blob[];
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(0)} MB`;

function once(el: HTMLVideoElement, event: string, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => () => {
      clearTimeout(t);
      el.removeEventListener(event, yes);
      el.removeEventListener("error", no);
      fn();
    };
    const yes = done(resolve);
    const no = done(() => reject(new Error("unreadable")));
    const t = setTimeout(no, ms);
    el.addEventListener(event, yes);
    el.addEventListener("error", no);
  });
}

/** Refuses, with a reason, anything that would not play on every phone. */
export async function checkVideo(file: File): Promise<CheckedVideo> {
  if (file.size > MEDIA_MAX_VIDEO_BYTES) throw new Error(`This video is ${mb(file.size)}. Uploads can be up to ${mb(MEDIA_MAX_VIDEO_BYTES)}: upload it to YouTube and use the link instead.`);
  const problem = mp4Problem(await readMp4(file), MEDIA_MAX_VIDEO_SECONDS);
  if (problem) throw new Error(problem);

  const url = URL.createObjectURL(file);
  const el = document.createElement("video");
  el.muted = true;
  el.playsInline = true;
  el.preload = "auto";
  try {
    const ready = once(el, "loadedmetadata", 20_000); // iPhone reports no more than this before play
    el.src = url;
    el.load();
    await ready;
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("This browser could not open the video. Try exporting it again as MP4 (H.264), or use a YouTube link.");
  }
  const { duration, videoWidth: width, videoHeight: height } = el;
  if (!Number.isFinite(duration) || duration > MEDIA_MAX_VIDEO_SECONDS + 1 || !width || !height) {
    URL.revokeObjectURL(url);
    throw new Error("The length or size of this video could not be read. Try exporting it again, or use a YouTube link.");
  }
  const frames: Blob[] = [];
  for (const at of [0.08, 0.3, 0.55, 0.8]) {
    try {
      const seeked = once(el, "seeked", 5000);
      el.currentTime = duration * at;
      await seeked;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d")?.drawImage(el, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
      if (blob) frames.push(blob);
    } catch {
      break; // the editor can still choose a cover image
    }
  }
  el.removeAttribute("src");
  el.load();
  return { file, url, duration, width, height, frames };
}

export async function uploadVideo(v: CheckedVideo, userId: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<UploadedVideo> {
  const env = supabaseEnv();
  if (!env.ok) throw new Error(env.error);
  const token = async () => (await supabaseBrowser().auth.getSession()).data.session?.access_token;
  if (!(await token())) throw new Error("Your session has expired. Sign in again.");
  const path = videoUploadPath(userId, await sha256Hex(await v.file.arrayBuffer()));
  const done: UploadedVideo = { path, duration: Math.round(v.duration * 10) / 10, width: v.width, height: v.height };
  const { Upload } = await import("tus-js-client");
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(v.file, {
      // Large files go to the storage service directly, not through the API gateway.
      endpoint: `${env.url.replace(/^(https:\/\/[a-z0-9]+)\.supabase\.co$/, "$1.storage.supabase.co")}/storage/v1/upload/resumable`,
      retryDelays: [0, 2000, 5000, 10_000, 20_000],
      chunkSize: 6 * 1024 * 1024, // required by Supabase
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      headers: { apikey: env.publishableKey, "x-upsert": "false" },
      // A slow upload can outlive the access token: use the current one for every request.
      onBeforeRequest: async (req) => req.setHeader("Authorization", `Bearer ${(await token()) ?? ""}`),
      metadata: { bucketName: MEDIA_VIDEO_BUCKET, objectName: path, contentType: "video/mp4", cacheControl: "604800" },
      onProgress: (sent, total) => onProgress(sent / total),
      onSuccess: () => resolve(),
      // Retry dropped connections, server errors and a briefly locked upload; a refusal or "already exists" is final.
      onShouldRetry: (e) => {
        const status = e.originalResponse?.getStatus() ?? 0;
        return status === 0 || status >= 500 || status === 423 || status === 429;
      },
      onError: (e) => {
        const res = "originalResponse" in e ? e.originalResponse : null;
        const status = res?.getStatus() ?? 0;
        const body = res?.getBody() ?? "";
        // The same file is already stored (the name is its content hash): nothing to send.
        if (status === 409 || /already exists|duplicate/i.test(body)) return resolve();
        if (status === 401 || status === 403 || /row-level security/i.test(body)) return reject(new Error("Upload refused. Only administrators can upload videos (at most 30 a day). Sign in again if you are one."));
        if (status === 413 || /exceeded the maximum/i.test(body)) return reject(new Error("The storage service refused the file as too large. Use a YouTube link instead."));
        reject(new Error("The upload stopped. Check your connection and press Try again: it continues where it left off."));
      },
    });
    signal.addEventListener("abort", () => {
      void upload.abort();
      reject(new DOMException("Cancelled", "AbortError"));
    });
    upload
      .findPreviousUploads()
      .then((prev) => {
        if (prev[0]) upload.resumeFromPreviousUpload(prev[0]);
        if (!signal.aborted) upload.start();
      })
      .catch(reject);
  });
  return done;
}
