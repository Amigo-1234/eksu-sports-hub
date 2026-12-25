"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { describeDbError } from "@/lib/admin/errors";
import type { ActionState } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { removeFiles } from "./files";
import { getMediaDeskSession } from "./session";

const ok = (message: string, data?: Record<string, string>): ActionState => ({ ok: true, message, data, at: Date.now() });
const fail = (error: string): ActionState => ({ ok: false, error, at: Date.now() });

/**
 * Save (and optionally submit) a contributor item. The payload is validated
 * again in Postgres (media_save): team scope, photo folders, consent, rights,
 * limits. Nothing here can widen what the database allows.
 */
export async function saveMediaItem(payload: Record<string, unknown>): Promise<ActionState> {
  const s = await getMediaDeskSession();
  if (s.kind !== "ok") return fail(s.kind === "anonymous" ? "Your session has expired. Sign in again." : "Media desk access required.");
  if (!payload || typeof payload !== "object" || JSON.stringify(payload).length > 60_000) return fail("The submission is too large.");
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("media_save", { p: payload });
  if (error) return fail(describeDbError(error));
  revalidatePath("/media-desk", "layout");
  revalidatePath("/admin/media", "layout");
  const submitted = payload.submit === true;
  return ok(submitted ? "Sent to the editors. You will see their decision here." : "Draft saved.", { id: String(data) });
}

/** Delete a draft and its uploaded files. */
export async function deleteMediaItem(id: string): Promise<ActionState> {
  const s = await getMediaDeskSession();
  if (s.kind !== "ok") return fail("Media desk access required.");
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("media_delete", { p_id: id });
  if (error) return fail(describeDbError(error));
  const files = data as { paths?: string[]; public?: string[]; videos?: string[] } | null;
  await removeFiles(files?.paths ?? [], files?.public ?? [], { uploads: files?.videos });
  revalidatePath("/media-desk", "layout");
  revalidatePath("/admin/media", "layout");
  return ok("Deleted.");
}

export async function signOutMediaDesk(): Promise<void> {
  const db = await createSupabaseServerClient();
  await db.auth.signOut();
  redirect("/media-desk/login");
}
