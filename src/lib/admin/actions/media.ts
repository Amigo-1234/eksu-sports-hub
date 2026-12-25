"use server";

import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { notifyIndexNow } from "@/lib/indexnow";
import { mediaSlug, type PublicPhoto, type UploadedPhoto, type UploadedVideo } from "@/lib/media/core";
import type { MediaItemFull as MediaItemFullLike } from "@/lib/media/desk-data";
import { copyToNews, copyToPublic, copyVideoToPublic, removeFiles } from "@/lib/media/files";
import { PLATFORM_PUBLISHER } from "@/lib/media/publisher";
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
  revalidatePath(PLATFORM_PUBLISHER.path);
  if (slug) revalidatePath(`/media/${slug}`);
  updateTag(MEDIA_TAG);
  updateTag(PUBLIC_DATA_TAG);
}

type Db = Parameters<Parameters<typeof adminAction>[0]>[0]["db"];

async function load(db: Db, itemId: string): Promise<MediaItemFullLike> {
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
    const res = check(await db.rpc("admin_media_review", { p_id: itemId, p_action: action, p_note: note })) as { status: string; public: string[]; public_video: string | null };
    if (res.public?.length || res.public_video) await removeFiles([], res.public ?? [], { published: [res.public_video] });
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
    if (item.kind === "PHOTOS" && item.photos.length === 0) throw new Invalid("No photos to publish.");
    const files = await publicCopies(itemId, item.photos, item.video_file);
    const slug = item.slug ?? mediaSlug(item.title, itemId);
    check(await db.rpc("admin_media_publish", { p_id: itemId, p_slug: slug, p_public_photos: files.photos, p_featured: featured, p_public_video: files.video }));
    refresh(slug);
    await announce(db, slug, { teamIds: item.team_id ? [item.team_id] : item.team_ids, matchId: item.match_id, competitionId: item.competition_id });
    return ok("Published.", { slug });
  });
}

/** Copies an item's photos (or cover) and video file to the public bucket, inside the storage service. */
async function publicCopies(itemId: string, photos: UploadedPhoto[], video: UploadedVideo | null): Promise<{ photos: PublicPhoto[]; video: string | null }> {
  const copied = photos.length ? await copyToPublic(itemId, photos) : { ok: true as const, photos: [] };
  if (!copied.ok) throw new Invalid(copied.error);
  const file = video ? await copyVideoToPublic(itemId, video.path) : { ok: true as const, path: null };
  if (!file.ok) throw new Invalid(file.error);
  return { photos: copied.photos, video: file.path };
}

/** Tells search engines about a new or changed post and the pages that show it. */
async function announce(db: Db, slug: string, about: { teamIds: string[]; matchId: string | null; competitionId: string | null }) {
  const { data } = about.teamIds.length ? await db.from("teams").select("id, slug").in("id", about.teamIds) : { data: [] };
  notifyIndexNow(
    [`/media/${slug}`, "/media", ...(data ?? []).map((t) => `/teams/${t.slug ?? t.id}`), about.matchId ? `/matches/${about.matchId}` : null, about.competitionId ? `/competitions/${about.competitionId}` : null],
    "media published",
  );
}

/**
 * The administrator's own post: saved as a draft, published straight away, or
 * a live post updated in place (same address and date, even when its video is
 * replaced). No review queue. Postgres checks ADMIN and applies the change in
 * one step; if anything fails, what is live stays as it was.
 */
export async function saveOfficialPost(payload: Record<string, unknown>, opts: { publish: boolean; featured?: boolean }): Promise<ActionState> {
  let savedId = typeof payload?.id === "string" ? payload.id : "";
  const res = await adminAction(async ({ db }) => {
    if (!payload || typeof payload !== "object" || JSON.stringify(payload).length > 60_000) throw new Invalid("The post is too large.");
    if (payload.kind !== "VIDEO" && payload.kind !== "PHOTOS") throw new Invalid("Choose video or photos.");
    if (!opts.publish || !savedId) savedId = check(await db.rpc("media_save", { p: { ...payload, id: savedId, submit: false } })) as string;
    if (!opts.publish) {
      revalidatePath("/admin/media", "layout");
      return ok("Draft saved. Nothing is public yet.");
    }
    const before = await load(db, savedId);
    const files = await publicCopies(savedId, (payload.photos as UploadedPhoto[] | undefined) ?? [], (payload.video_file as UploadedVideo | null | undefined) ?? null);
    const done = check(
      await db.rpc("admin_media_post", {
        p: { ...payload, id: savedId },
        p_slug: before.slug ?? mediaSlug(String(payload.title ?? ""), savedId),
        p_public_photos: files.photos,
        p_public_video: files.video,
        p_featured: Boolean(opts.featured),
      }),
    ) as { slug: string; public: string[]; public_video: string | null; videos: string[] };
    await removeFiles([], done.public, { published: [done.public_video], uploads: done.videos });
    refresh(done.slug);
    const item = await load(db, savedId);
    await announce(db, done.slug, { teamIds: item.team_id ? [item.team_id] : item.team_ids, matchId: item.match_id, competitionId: item.competition_id });
    return ok(before.status === "PUBLISHED" ? "The live post is updated." : "Published. It is live in the Media Centre.", { slug: done.slug });
  });
  // The draft exists even when publishing failed: the form must continue with it, not create a second one.
  return res && { ...res, data: { ...res.data, ...(savedId ? { id: savedId } : {}) } };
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
    const res = check(await db.rpc("admin_media_purge", { p_id: itemId })) as { paths: string[]; videos: string[] };
    await removeFiles(res.paths ?? [], [], { uploads: res.videos });
    refresh();
    return ok("Files deleted. The record and its history are kept.");
  });
}

export async function deleteOrphanUploads(): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const paths = (check(await db.rpc("admin_media_orphans")) as string[]) ?? [];
    const videos = (check(await db.rpc("admin_media_video_orphans")) as string[]) ?? [];
    await removeFiles(paths, [], { uploads: videos });
    const n = paths.length + videos.length;
    return ok(n ? `Deleted ${n} unused upload${n === 1 ? "" : "s"}.` : "No unused uploads older than 2 days.");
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
