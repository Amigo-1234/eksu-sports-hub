/**
 * Link-preview (Open Graph / Twitter) image for a news story.
 *
 * WhatsApp, Facebook, X and other preview bots fetch the og:image every time a
 * story is shared. Pointing them at the full-size photo in /public/news sends
 * 400 KB to 1 MB from the server per preview. Photos stored with the site are
 * sent through Next's image optimizer at 1,200 px instead (an allowed width in
 * next.config.ts, default quality 75), which is resized once and then served
 * from its on-disk cache. Remote photos (Supabase Storage) are left as they
 * are: they don't use this server's bandwidth.
 */

/** The largest preview width; must be one of `images.deviceSizes` in next.config.ts. */
export const PREVIEW_WIDTH = 1200;
/** Must be one of `images.qualities` (Next 16 allows only 75 unless configured). */
export const PREVIEW_QUALITY = 75;

export interface PreviewImage {
  url: string;
  width: number;
  height: number;
}

const RESIZABLE = /\.(jpe?g|png|webp)$/i;

export function previewImage(img: { src: string; width: number; height: number }): PreviewImage {
  const local = img.src.startsWith("/") && !img.src.startsWith("//");
  if (!local || !RESIZABLE.test(img.src)) return { url: img.src, width: img.width, height: img.height };
  // The optimizer never enlarges: a narrower photo comes back at its own size.
  const scale = Math.min(1, PREVIEW_WIDTH / img.width);
  return {
    url: `/_next/image?url=${encodeURIComponent(img.src)}&w=${PREVIEW_WIDTH}&q=${PREVIEW_QUALITY}`,
    width: Math.round(img.width * scale),
    height: Math.round(img.height * scale),
  };
}
