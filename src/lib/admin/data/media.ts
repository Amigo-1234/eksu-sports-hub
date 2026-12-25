import "server-only";
import type { MediaKind, MediaStatus } from "@/lib/media/core";
import type { Publisher } from "@/lib/media/publisher";
import { adminDb, must } from "./db";

export interface InboxItem {
  id: string; kind: MediaKind; status: MediaStatus; title: string; category: string; team_name: string | null;
  created_by_name: string | null; updated_at: string; submitted_at: string | null; published_at: string | null;
  slug: string | null; photos: number; cover: string | null; video_id: string | null; news_post_id: string | null;
  publisher: Publisher; video_provider: string | null;
}

/** Statuses, plus the two lists of posts published as EKSU Sports Hub. */
export type InboxCount = MediaStatus | "OFFICIAL" | "OFFICIAL_VIDEOS";

export interface MediaRep {
  user_id: string; name: string; email: string; deactivated_at: string | null; has_role: boolean; last_sign_in_at: string | null;
  teams: { team_id: string; name: string; assigned_at: string }[];
  counts: Partial<Record<MediaStatus, number>>;
}

export async function mediaInbox(status: string, page: number, size = 30) {
  const { db } = await adminDb();
  const res = must(await db.rpc("admin_media_list", { p_status: status, p_limit: size + 1, p_offset: (page - 1) * size }), "media") as {
    counts: Partial<Record<InboxCount, number>>;
    items: InboxItem[];
  };
  return { counts: res.counts ?? {}, items: res.items.slice(0, size), hasMore: res.items.length > size };
}

export async function mediaReps(): Promise<MediaRep[]> {
  const { db } = await adminDb();
  return (must(await db.rpc("admin_media_reps"), "media representatives") ?? []) as MediaRep[];
}

/** Submissions waiting for an editor (dashboard task). Never throws. */
export async function mediaAwaitingReview(): Promise<number> {
  try {
    const { counts } = await mediaInbox("INBOX", 1, 1);
    return (counts.SUBMITTED ?? 0) + (counts.UNDER_REVIEW ?? 0);
  } catch {
    return 0;
  }
}
