import "server-only";
import { adminDb, must } from "./db";

export interface FanCommentRow {
  id: string;
  target_kind: "match" | "news" | "media";
  target_id: string;
  /** Page the comment is on; null when a media post is not published. */
  href: string | null;
  parent_id: string | null;
  author_name: string;
  body: string;
  report_count: number;
  hidden_at: string | null;
  hidden_reason: string | null;
  created_at: string;
}

export type FanFilter = "reported" | "hidden" | "all";

/** Fan comments for moderation (admins only, under RLS). */
export async function listFanComments(filter: FanFilter, q?: string): Promise<FanCommentRow[]> {
  const { db } = await adminDb();
  let query = db
    .from("fan_comments")
    .select("id, target_kind, target_id, parent_id, author_name, body, report_count, hidden_at, hidden_reason, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (filter === "reported") query = query.gt("report_count", 0).is("hidden_at", null);
  if (filter === "hidden") query = query.not("hidden_at", "is", null);
  if (q) query = query.or(`body.ilike.%${q.replace(/[%,()*]/g, " ")}%,author_name.ilike.%${q.replace(/[%,()*]/g, " ")}%`);
  const rows = must(await query, "fan comments") as Omit<FanCommentRow, "href">[];
  const mediaIds = [...new Set(rows.flatMap((r) => (r.target_kind === "media" ? [r.target_id] : [])))];
  const { data: posts } = mediaIds.length ? await db.from("media_items").select("id, slug").in("id", mediaIds) : { data: [] };
  const slugs = new Map((posts ?? []).map((p) => [p.id as string, p.slug as string | null]));
  return rows.map((r) => ({
    ...r,
    href: r.target_kind === "match" ? `/matches/${r.target_id}` : r.target_kind === "news" ? `/news/${r.target_id}` : slugs.get(r.target_id) ? `/media/${slugs.get(r.target_id)}` : null,
  }));
}
