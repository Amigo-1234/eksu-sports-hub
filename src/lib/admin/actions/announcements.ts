"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { matchAnnouncement } from "@/lib/ai/content";
import { matchFactsOf } from "@/lib/ai/match-facts";
import { getMatch } from "@/lib/data";
import { cleanContent, DEFAULT_CONTENT, type AnnouncementContent } from "@/lib/announcements";
import type { ActionState } from "../types";
import { adminAction, check, id, Invalid, ok } from "./util";

/*
 * Announcement Card drafts (Admin → Announcement Cards). Plain table writes as the
 * signed-in admin: RLS allows ADMIN only and the audit trigger records every change.
 */

const MISSING = "The Announcement Cards database update has not been applied yet. Run apply-announcement-cards.sql in Supabase first.";
const missingTable = (e: { code?: string; message?: string } | null) => !!e && (e.code === "42P01" || /announcement_cards/.test(e.message ?? ""));

/** New card with the default structure, then open it in the editor. */
export async function createAnnouncementCard(): Promise<ActionState> {
  let newId: string | null = null;
  const res = await adminAction(async ({ db }) => {
    const { data, error } = await db.from("announcement_cards").insert({ title: DEFAULT_CONTENT.title, content: DEFAULT_CONTENT }).select("id").single();
    if (missingTable(error)) throw new Invalid(MISSING);
    check({ data, error });
    newId = (data as { id: string }).id;
    return ok("Card created.");
  });
  if (res?.ok && newId) redirect(`/admin/announcements/${newId}`);
  return res;
}

/** New card filled from a match record by ordinary code, then open it in the editor. */
export async function createMatchAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  let newId: string | null = null;
  const res = await adminAction(async ({ db }) => {
    const m = await getMatch(id(fd, "match_id", "Match"));
    if (!m || m.isDemo) throw new Invalid("That match is not public, so a card cannot be made from it.");
    const content = cleanContent({ ...DEFAULT_CONTENT, ...matchAnnouncement(matchFactsOf(m, Date.now())), accent: "navy" });
    const { data, error } = await db.from("announcement_cards").insert({ title: content.title, content }).select("id").single();
    if (missingTable(error)) throw new Invalid(MISSING);
    check({ data, error });
    newId = (data as { id: string }).id;
    return ok("Card created.");
  });
  if (res?.ok && newId) redirect(`/admin/announcements/${newId}`);
  return res;
}

/** Save the editor's current content (called directly from the editor). */
export async function saveAnnouncementCard(cardId: string, content: AnnouncementContent): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    if (!/^[0-9a-f-]{36}$/i.test(cardId)) throw new Invalid("Card not found.");
    const c = cleanContent(content);
    const { error } = await db.from("announcement_cards").update({ title: c.title.trim() || "Untitled card", content: c }).eq("id", cardId);
    if (missingTable(error)) throw new Invalid(MISSING);
    check({ data: null, error });
    revalidatePath("/admin/announcements");
    return ok("Draft saved.");
  });
}

/** Copy an existing card and open the copy. */
export async function duplicateAnnouncementCard(_: ActionState, fd: FormData): Promise<ActionState> {
  let newId: string | null = null;
  const res = await adminAction(async ({ db }) => {
    const src = check(await db.from("announcement_cards").select("title, content").eq("id", id(fd, "id", "Card")).single()) as { title: string; content: unknown };
    const c = cleanContent(src.content);
    const { data, error } = await db.from("announcement_cards").insert({ title: `Copy of ${src.title}`.slice(0, 140), content: c }).select("id").single();
    check({ data, error });
    newId = (data as { id: string }).id;
    return ok("Card duplicated.");
  });
  if (res?.ok && newId) redirect(`/admin/announcements/${newId}`);
  return res;
}

export async function deleteAnnouncementCard(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await adminAction(async ({ db }) => {
    check({ data: null, error: (await db.from("announcement_cards").delete().eq("id", id(fd, "id", "Card"))).error });
    revalidatePath("/admin/announcements");
    return ok("Card deleted.");
  });
  if (res?.ok) redirect("/admin/announcements");
  return res;
}
