import "server-only";
import { serviceClient } from "@/lib/registration/server";
import { MEDIA_PUBLIC_BUCKET, MEDIA_UPLOAD_BUCKET, MEDIA_VIDEO_BUCKET, publicPathFor, publicVideoPathFor, thumbOf, type PublicPhoto, type UploadedPhoto } from "./core";

/*
 * Storage work that needs the server-only secret key. Never exported from a
 * "use server" module: callers must first get the database's authorisation
 * (an RPC that checked the role and returned the paths).
 */

export async function removeFiles(privatePaths: string[], publicPaths: string[] = [], videos: { uploads?: string[]; published?: (string | null | undefined)[] } = {}) {
  const svc = serviceClient();
  if (!svc) return;
  const priv = privatePaths.filter(Boolean);
  const pub = publicPaths.filter(Boolean).flatMap((p) => [p, thumbOf(p)]);
  if (priv.length) await svc.storage.from(MEDIA_UPLOAD_BUCKET).remove(priv);
  const live = [...pub, ...(videos.published ?? []).filter((p): p is string => Boolean(p))];
  if (live.length) await svc.storage.from(MEDIA_PUBLIC_BUCKET).remove(live);
  if (videos.uploads?.length) await svc.storage.from(MEDIA_VIDEO_BUCKET).remove(videos.uploads);
}

/**
 * Copies approved photos from the private bucket to the public one under
 * items/<id>/ (full + thumbnail). Returns the public photo list, or an error.
 * Copies are made by the storage service itself; nothing passes through Render.
 */
export async function copyToPublic(itemId: string, photos: UploadedPhoto[]): Promise<{ ok: true; photos: PublicPhoto[] } | { ok: false; error: string }> {
  const svc = serviceClient();
  if (!svc) return { ok: false, error: "Publishing photos is not available right now (storage key missing)." };
  const out: PublicPhoto[] = [];
  for (const p of photos) {
    const full = publicPathFor(itemId, p.path);
    const thumb = publicPathFor(itemId, p.thumb);
    for (const [from, to] of [[p.path, full], [p.thumb, thumb]] as const) {
      const r = await svc.storage.from(MEDIA_UPLOAD_BUCKET).copy(from, to, { destinationBucket: MEDIA_PUBLIC_BUCKET });
      if (r.error && !/exist/i.test(r.error.message)) return { ok: false, error: "A photo could not be copied for publishing. Try again." };
    }
    out.push({ path: full, thumb, width: p.width, height: p.height, ...(p.alt ? { alt: p.alt } : {}), ...(p.caption ? { caption: p.caption } : {}), source: p.path });
  }
  return { ok: true, photos: out };
}

/** Publishes a video file: a copy made inside the storage service (never through Render). */
export async function copyVideoToPublic(itemId: string, path: string): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const svc = serviceClient();
  if (!svc) return { ok: false, error: "Publishing videos is not available right now (storage key missing)." };
  const to = publicVideoPathFor(itemId, path);
  const r = await svc.storage.from(MEDIA_VIDEO_BUCKET).copy(path, to, { destinationBucket: MEDIA_PUBLIC_BUCKET });
  if (r.error && !/exist/i.test(r.error.message)) return { ok: false, error: "The video could not be copied for publishing. Try again." };
  return { ok: true, path: to };
}

/** Copies photos into the newsroom bucket (news-media) for a story draft. */
export async function copyToNews(slug: string, photos: UploadedPhoto[], fallbackAlt: string) {
  const svc = serviceClient();
  if (!svc) return [];
  const out: { path: string; alt: string; caption?: string; width: number; height: number }[] = [];
  for (const p of photos.slice(0, 12)) {
    const name = (p.path.split("/").pop() ?? "").replace(/\.(jpg|webp)$/, "");
    const path = `posts/${slug}/${name.slice(0, 64)}.jpg`;
    const r = await svc.storage.from(MEDIA_UPLOAD_BUCKET).copy(p.path, path, { destinationBucket: "news-media" });
    if (r.error && !/exist/i.test(r.error.message)) continue;
    out.push({ path, alt: (p.alt || p.caption || fallbackAlt).slice(0, 200), ...(p.caption ? { caption: p.caption } : {}), width: p.width, height: p.height });
  }
  return out;
}
