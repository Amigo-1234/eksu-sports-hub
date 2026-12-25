/**
 * Media Centre: shared, dependency-free helpers (server, browser and tests).
 *
 * Videos are YouTube embeds (provider + video id), or, for administrators, a
 * short MP4 in our own storage (provider "upload"). Add an embed provider by
 * adding an entry to VIDEO_PROVIDERS (parse, embed, thumbnail) and allowing it
 * in the media_items.video_provider check constraint.
 */

export type MediaKind = "PHOTOS" | "VIDEO" | "STORY";
export type MediaStatus = "DRAFT" | "SUBMITTED" | "UNDER_REVIEW" | "CHANGES_REQUESTED" | "APPROVED" | "PUBLISHED" | "REJECTED" | "REMOVED";
export type PeopleConsent = "NO_PEOPLE" | "ADULTS" | "MINORS_GUARDIAN_CONSENT";

export const MEDIA_UPLOAD_BUCKET = "media-uploads";
export const MEDIA_PUBLIC_BUCKET = "media-public";
export const MEDIA_MAX_PHOTOS = 40;
/** Longest edge of the stored photo / thumbnail, in pixels (compressed in the browser). */
export const MEDIA_FULL_EDGE = 2048;
export const MEDIA_THUMB_EDGE = 640;
export const MEDIA_MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
/** Largest original a contributor may pick (it is compressed before upload). */
export const MEDIA_MAX_SOURCE_BYTES = 40 * 1024 * 1024;
export const MEDIA_PAGE_SIZE = 18;

/** Private bucket for administrators' video files; published copies go to MEDIA_PUBLIC_BUCKET. */
export const MEDIA_VIDEO_BUCKET = "media-videos";
/** Same limits as the bucket and private.media_clean_video. Longer or larger videos belong on YouTube. */
export const MEDIA_MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MEDIA_MAX_VIDEO_SECONDS = 180;

export interface UploadedVideo {
  path: string;
  duration: number;
  width: number;
  height: number;
  size?: number;
}

export const MEDIA_STATUS_LABEL: Record<MediaStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  REMOVED: "Removed",
};

export const MEDIA_KIND_LABEL: Record<MediaKind, string> = { PHOTOS: "Photos", VIDEO: "Video", STORY: "Story" };

export const VIDEO_CATEGORIES = [
  ["HIGHLIGHTS", "Match highlights"],
  ["INTERVIEW", "Interview"],
  ["TRAINING", "Training"],
  ["BEHIND_THE_SCENES", "Behind the scenes"],
  ["ARRIVALS", "Arrivals"],
  ["DOCUMENTARY", "Documentary"],
  ["PROMO", "Promo"],
  ["ANNOUNCEMENT", "Announcement"],
] as const;

export const PHOTO_CATEGORIES = [
  ["MATCHDAY", "Matchday"],
  ["TRAINING", "Training"],
  ["PORTRAITS", "Player portraits"],
  ["TEAM_PHOTO", "Team photo"],
  ["ARRIVALS", "Arrivals"],
  ["BEHIND_THE_SCENES", "Behind the scenes"],
  ["EVENT", "Event"],
] as const;

export const STORY_CATEGORIES = [
  ["MATCH_REPORT", "Match report notes"],
  ["TEAM_NEWS", "Team news"],
  ["INTERVIEW", "Interview notes"],
  ["ANNOUNCEMENT", "Announcement"],
] as const;

const ALL_CATEGORIES: Record<string, string> = Object.fromEntries([...VIDEO_CATEGORIES, ...PHOTO_CATEGORIES, ...STORY_CATEGORIES, ["OTHER", "Other"]]);
export const categoryLabel = (c: string) => ALL_CATEGORIES[c] ?? "Other";

export const CONSENT_OPTIONS: [PeopleConsent, string][] = [
  ["NO_PEOPLE", "No identifiable people"],
  ["ADULTS", "Adults only, who agreed to appear"],
  ["MINORS_GUARDIAN_CONSENT", "Includes under-18s, with a parent or guardian's consent"],
];

// ── Video providers ──────────────────────────────────────────────────────────

export interface VideoRef {
  provider: "youtube";
  id: string;
}

interface VideoProvider {
  label: string;
  parse(url: URL): string | null;
  embedUrl(id: string, opts?: { start?: number; muted?: boolean }): string;
  watchUrl(id: string): string;
  thumbnail(id: string, size?: "hq" | "max"): string;
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export const VIDEO_PROVIDERS: Record<VideoRef["provider"], VideoProvider> = {
  youtube: {
    label: "YouTube",
    parse(u) {
      const host = u.hostname.toLowerCase();
      let id: string | null = null;
      if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
      else if (YT_HOSTS.has(host)) {
        const parts = u.pathname.split("/").filter(Boolean);
        if (parts[0] === "watch") id = u.searchParams.get("v");
        else if (["shorts", "embed", "live", "v", "e"].includes(parts[0] ?? "")) id = parts[1] ?? null;
      }
      return id && YT_ID.test(id) ? id : null;
    },
    // Privacy-enhanced domain: no YouTube cookies until the visitor plays.
    embedUrl: (id, { start = 0, muted = false } = {}) =>
      `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&enablejsapi=1${muted ? "&mute=1" : ""}${start > 0 ? `&start=${Math.floor(start)}` : ""}`,
    watchUrl: (id) => `https://www.youtube.com/watch?v=${id}`,
    thumbnail: (id, size = "hq") => `https://i.ytimg.com/vi/${id}/${size === "max" ? "maxresdefault" : "hqdefault"}.jpg`,
  },
};

/** Recognises a pasted video link; null for anything else (no other hosts are embedded). */
export function parseVideoUrl(raw: string): VideoRef | null {
  const s = raw.trim();
  if (!s || s.length > 500) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  for (const [provider, p] of Object.entries(VIDEO_PROVIDERS) as [VideoRef["provider"], VideoProvider][]) {
    const id = p.parse(u);
    if (id) return { provider, id };
  }
  return null;
}

export const videoProvider = (p: string | null | undefined) => (p && p in VIDEO_PROVIDERS ? VIDEO_PROVIDERS[p as VideoRef["provider"]] : null);

// ── Photos and storage paths ────────────────────────────────────────────────

export interface UploadedPhoto {
  path: string;
  thumb: string;
  width: number;
  height: number;
  alt?: string;
  caption?: string;
}

export interface PublicPhoto extends UploadedPhoto {
  /** The private upload this public copy was made from (captions follow edits). */
  source?: string;
}

const HASH = /^[0-9a-f]{16,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Private upload path for a photo: <team or "admin">/<uploader>/<content hash>.jpg
 * (+ "-t" for the thumbnail). The content hash makes re-uploads of the same
 * photo land on the same name (duplicate protection) and leaks nothing.
 */
export function uploadPath(folder: string, userId: string, hash: string, thumb = false): string {
  if (!(folder === "admin" || UUID.test(folder)) || !UUID.test(userId) || !HASH.test(hash)) throw new Error("Invalid upload path");
  return `${folder}/${userId}/${hash}${thumb ? "-t" : ""}.jpg`;
}

/** Private upload path for an administrator's video: admin/<uploader>/<content hash>.mp4 */
export function videoUploadPath(userId: string, hash: string): string {
  if (!UUID.test(userId) || !HASH.test(hash)) throw new Error("Invalid upload path");
  return `admin/${userId}/${hash}.mp4`;
}

/** Public copy made on publish: items/<item id>/<hash>.mp4 */
export function publicVideoPathFor(itemId: string, path: string): string {
  const name = path.split("/").pop() ?? "";
  if (!UUID.test(itemId) || !/^[0-9a-f]{16,64}\.mp4$/.test(name)) throw new Error("Invalid video path");
  return `items/${itemId}/${name}`;
}

export const thumbOf = (path: string) => path.replace(/\.(jpg|webp)$/, "-t.$1");

/** Public copy path made on publish: items/<item id>/<hash>(-t).jpg */
export function publicPathFor(itemId: string, uploadPathValue: string): string {
  const name = uploadPathValue.split("/").pop() ?? "";
  if (!UUID.test(itemId) || !/^[0-9a-f]{16,64}(-t)?\.(jpg|webp)$/.test(name)) throw new Error("Invalid photo path");
  return `items/${itemId}/${name}`;
}

export function mediaPublicUrl(path: string, base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""): string {
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${MEDIA_PUBLIC_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/** Fits width × height inside a square of `edge`, never enlarging. */
export function fitWithin(width: number, height: number, edge: number): { width: number; height: number } {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** URL slug for a published item: words of the title + the start of its id (stable, unique). */
export function mediaSlug(title: string, id: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return `${words || "media"}-${id.replace(/-/g, "").slice(0, 8)}`;
}

/** Which actions an editor may take from a status (mirrors admin_media_review). */
export function reviewActions(status: MediaStatus, kind: MediaKind): string[] {
  const a: string[] = [];
  if (status === "SUBMITTED") a.push("START_REVIEW");
  if (["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED", "DRAFT"].includes(status)) a.push("APPROVE");
  if (["SUBMITTED", "UNDER_REVIEW", "APPROVED"].includes(status)) a.push("REQUEST_CHANGES");
  if (["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED", "APPROVED"].includes(status)) a.push("REJECT");
  if (kind !== "STORY" && ["APPROVED", "SUBMITTED", "UNDER_REVIEW", "DRAFT"].includes(status)) a.push("PUBLISH");
  if (status === "PUBLISHED") a.push("UNPUBLISH", "REMOVE");
  return a;
}

/** Status shown to contributors: editors' internal steps are simplified. */
export function contributorStatus(s: MediaStatus): { label: string; tone: "muted" | "brand" | "warn" | "ok" | "bad" } {
  switch (s) {
    case "DRAFT":
      return { label: "Draft", tone: "muted" };
    case "SUBMITTED":
    case "UNDER_REVIEW":
      return { label: s === "SUBMITTED" ? "Submitted" : "Under review", tone: "brand" };
    case "CHANGES_REQUESTED":
      return { label: "Changes requested", tone: "warn" };
    case "APPROVED":
      return { label: "Approved", tone: "ok" };
    case "PUBLISHED":
      return { label: "Published", tone: "ok" };
    case "REJECTED":
      return { label: "Not accepted", tone: "bad" };
    case "REMOVED":
      return { label: "Removed", tone: "bad" };
  }
}
