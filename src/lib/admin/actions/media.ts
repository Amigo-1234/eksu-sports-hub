"use server";

import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { notifyIndexNow } from "@/lib/indexnow";
import { mediaSlug } from "@/lib/media/core";
import type { MediaItemFull as MediaItemFullLike } from "@/lib/media/desk-data";
import { copyToNews, copyToPublic, removeFiles } from "@/lib/media/files";
import { MEDIA_TAG } from "@/lib/media/tags";
import { createInviteLink, setSignInBlocked } from "../authAdmin";
import { confirmUrl, siteOriginForLinks as origin } from "../links";
import type { ActionState } from "../types";
import { adminAction, bool, check, fail, id, Invalid, ok, oneOf, text } from "./util";

/*
 * Editorial actions on media submissions. Each one runs as the signed-in admin:
 * Postgres re-checks ADMIN, enforces the status machine, logs the item history
 * and writes audit_log. Storage copies/deletions happen only after the
 * database has accepted the decision.
 */

const REVIEW = ["START_REVIEW", "REQUEST_CHANGES", "APPROVE", "REJECT", "UNPUBLISH", "REMOVE"] as const;

function refresh(slug?: string | null) {
  revalidatePath("/admin/media", "layout");
  revalidatePath("/media-desk", "layout");
  revalidatePath("/media");
  if (slug) revalidatePath(`/media/${slug}`);
  updateTag(MEDIA_TAG);
  updateTag(PUBLIC_DATA_TAG);
}

async function load(db: Parameters<Parameters<typeof adminAction>[0]>[0]["db"], itemId: string): Promise<MediaItemFullLike> {
  const item = check(await db.rpc("media_get", { p_id: itemId })) as MediaItemFullLike | null;
  if (!item) throw new Invalid("Submission not found.");
  return item;
}

export async function reviewMedia(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const itemId = id(fd, "id", "Submission");
    const action = oneOf(fd, "action", REVIEW, "action");
    const note = text(fd, "note", { label: "Note", max: 2000 });
    const before = await load(db, itemId);
    const res = check(await db.rpc("admin_media_review", { p_id: itemId, p_action: action, p_note: note })) as { status: string; public: string[] };
    if (res.public?.length) await removeFiles([], res.public);
    refresh(before.slug);
    const msg: Record<(typeof REVIEW)[number], string> = {
      START_REVIEW: "Marked as under review.",
      REQUEST_CHANGES: "Sent back to the contributor with your note.",
      APPROVE: "Approved.",
      REJECT: "Rejected. The contributor sees your note.",
      UNPUBLISH: "Taken off the site. It stays approved and can be published again.",
      REMOVE: "Removed from the site.",
    };
    return ok(msg[action]);
  });
}

export async function publishMedia(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const itemId = id(fd, "id", "Submission");
    const featured = bool(fd, "featured");
    const item = await load(db, itemId);
    if (item.status === "PUBLISHED") throw new Invalid("Already published.");
    if (item.kind === "STORY") throw new Invalid("Stories go to the newsroom: use “Create news draft”.");
    let publicPhotos: unknown[] = [];
    if (item.kind === "PHOTOS") {
      if (item.photos.length === 0) throw new Invalid("No photos to publish.");
      const copied = await copyToPublic(itemId, item.photos);
      if (!copied.ok) return fail(copied.error);
      publicPhotos = copied.photos;
    }
    const slug = item.slug ?? mediaSlug(item.title, itemId);
    check(await db.rpc("admin_media_publish", { p_id: itemId, p_slug: slug, p_public_photos: publicPhotos, p_featured: featured }));
    refresh(slug);
    const teamPaths: string[] = [];
    if (item.team_id) {
      const { data } = await db.from("teams").select("id, slug").eq("id", item.team_id).maybeSingle();
      if (data) teamPaths.push(`/teams/${data.slug ?? data.id}`);
    }
    notifyIndexNow([`/media/${slug}`, "/media", ...teamPaths, item.match_id ? `/matches/${item.match_id}` : null], "media published");
    return ok("Published.", { slug });
  });
}

/** Story proposals (and photo sets with notes) become a newsroom draft, credited to the contributor. */
export async function mediaToNews(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const itemId = id(fd, "id", "Submission");
    const item = await load(db, itemId);
    if (item.news_post_id) throw new Invalid("Already sent to the newsroom.");
    const base = mediaSlug(item.title || "contributor-story", itemId).slice(0, 90).replace(/-+$/, "");
    const images = await copyToNews(base, item.photos, item.title || "Photo");
    const postId = check(await db.rpc("admin_media_to_news", { p_id: itemId, p_slug: base, p_images: images })) as string;
    refresh(item.slug);
    revalidatePath("/admin/news");
    return ok("News draft created. Review and edit it before publishing.", { postId });
  });
}

export async function purgeMedia(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const itemId = id(fd, "id", "Submission");
    const res = check(await db.rpc("admin_media_purge", { p_id: itemId })) as { paths: string[] };
    await removeFiles(res.paths ?? []);
    refresh();
    return ok("Files deleted. The record and its history are kept.");
  });
}

export async function deleteOrphanUploads(): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const paths = (check(await db.rpc("admin_media_orphans")) as string[]) ?? [];
    await removeFiles(paths);
    return ok(paths.length ? `Deleted ${paths.length} unused upload${paths.length === 1 ? "" : "s"}.` : "No unused uploads older than 2 days.");
  });
}

// ── Representatives ─────────────────────────────────────────────────────────

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Creates a media representative account (no password; one-time link) and assigns the team. */
export async function inviteMediaRep(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const email = text(fd, "email", { label: "Email", required: true, max: 200 }).toLowerCase();
    if (!EMAIL.test(email)) throw new Invalid("Enter a valid email address.");
    const displayName = text(fd, "display_name", { label: "Name", required: true, max: 80 });
    const teamId = id(fd, "team_id", "Team");
    const link = await createInviteLink(email, displayName);
    if (!link.ok) return fail(link.error);
    check(await db.rpc("admin_media_assign", { p_user: link.userId, p_team: teamId }));
    revalidatePath("/admin/media/reps");
    revalidatePath("/admin/staff");
    const url = confirmUrl(await origin(), link.tokenHash, "invite");
    return ok(`Invite created for ${email}. After setting a password they sign in at /media-desk.`, { link: url, userId: link.userId });
  });
}

export async function assignMediaRep(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(await db.rpc("admin_media_assign", { p_user: id(fd, "user_id", "Representative"), p_team: id(fd, "team_id", "Team") }));
    revalidatePath("/admin/media/reps");
    return ok("Team assigned.");
  });
}

export async function unassignMediaRep(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(await db.rpc("admin_media_unassign", { p_user: id(fd, "user_id", "Representative"), p_team: id(fd, "team_id", "Team") }));
    revalidatePath("/admin/media/reps");
    return ok("Team removed. Their past submissions are kept.");
  });
}

/** Suspend (block sign-in, keep history) or reactivate a representative. */
export async function setMediaRepActive(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const userId = id(fd, "user_id", "Representative");
    const active = fd.get("active") === "1";
    check(await db.rpc("admin_set_staff_active", { p_user_id: userId, p_active: active }));
    const ban = await setSignInBlocked(userId, !active);
    revalidatePath("/admin/media/reps");
    return ok(active ? "Representative reactivated." : `Representative suspended.${ban.ok ? "" : " (Sign-in could not be blocked at the auth service; their access is disabled in the database.)"}`);
  });
}

/** Revoke media access entirely: removes the MEDIA role and every team assignment. */
export async function revokeMediaRep(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const userId = id(fd, "user_id", "Representative");
    const teams = (fd.getAll("team_id") as string[]).filter(Boolean);
    for (const t of teams) check(await db.rpc("admin_media_unassign", { p_user: userId, p_team: t }));
    check(await db.rpc("admin_revoke_role", { p_user_id: userId, p_role: "MEDIA" }));
    revalidatePath("/admin/media/reps");
    return ok("Media access revoked. Their submissions and history are kept.");
  });
}
