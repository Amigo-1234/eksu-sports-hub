/**
 * News photos: stored in the public `news-media` Storage bucket under
 * posts/<story-slug>/<random>.<ext>. Shared by server and browser.
 */
export const NEWS_MEDIA_BUCKET = "news-media";
export const NEWS_MEDIA_MAX_BYTES = 5 * 1024 * 1024;
export const NEWS_MEDIA_MAX_PHOTOS = 12;

export interface NewsImage {
  path: string;
  alt: string;
  caption?: string;
  width: number;
  height: number;
}

const PATH = /^posts\/[a-z0-9-]{1,90}\/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp)$/;

/** Public URL of a stored news photo. */
export function newsImageUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${NEWS_MEDIA_BUCKET}/${path}`;
}

/** Cleans the editor's photo list (same rules the database enforces). */
export function parseNewsImages(raw: unknown): NewsImage[] | null {
  let v: unknown = raw;
  if (typeof raw === "string") {
    try {
      v = JSON.parse(raw || "[]");
    } catch {
      return null;
    }
  }
  if (!Array.isArray(v) || v.length > NEWS_MEDIA_MAX_PHOTOS) return null;
  const out: NewsImage[] = [];
  for (const i of v) {
    if (!i || typeof i !== "object") return null;
    const r = i as Record<string, unknown>;
    const path = String(r.path ?? "");
    const alt = String(r.alt ?? "").trim().slice(0, 200);
    const caption = String(r.caption ?? "").trim().slice(0, 300);
    const width = Math.round(Number(r.width));
    const height = Math.round(Number(r.height));
    if (!PATH.test(path) || !alt || !(width > 0 && width <= 20000) || !(height > 0 && height <= 20000)) return null;
    out.push({ path, alt, ...(caption ? { caption } : {}), width, height });
  }
  return out;
}
