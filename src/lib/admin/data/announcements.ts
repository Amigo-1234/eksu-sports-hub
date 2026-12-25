import "server-only";
import { adminDb } from "./db";
import { cleanContent, type AnnouncementContent } from "@/lib/announcements";

export interface AnnouncementRow {
  id: string;
  title: string;
  content: AnnouncementContent;
  updated_at: string;
  created_at: string;
}

/** All cards, newest first. null when the database table is not there yet. */
export async function listAnnouncementCards(): Promise<AnnouncementRow[] | null> {
  const { db } = await adminDb();
  const res = await db.from("announcement_cards").select("id, title, content, updated_at, created_at").order("updated_at", { ascending: false }).limit(200);
  if (res.error) return null;
  return ((res.data ?? []) as AnnouncementRow[]).map((r) => ({ ...r, content: cleanContent(r.content) }));
}

export async function getAnnouncementCard(id: string): Promise<AnnouncementRow | null> {
  const { db } = await adminDb();
  const res = await db.from("announcement_cards").select("id, title, content, updated_at, created_at").eq("id", id).maybeSingle();
  if (res.error || !res.data) return null;
  const r = res.data as AnnouncementRow;
  return { ...r, content: cleanContent(r.content) };
}
