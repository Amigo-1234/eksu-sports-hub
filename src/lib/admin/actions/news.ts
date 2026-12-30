"use server";

import { parseNewsImages } from "@/lib/news/media";
import { matchDraft } from "@/lib/news/templates";
import { getHeadToHead, getMatch, getMatches } from "@/lib/data";
import { matchFactsOf } from "@/lib/ai/match-facts";
import { outcomeFor } from "@/lib/match";
import { revalidatePath, updateTag } from "next/cache";
import { notifyIndexNow } from "@/lib/indexnow";
import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { NEWS_CATEGORIES } from "@/lib/news/feed";
import { STORIES } from "@/lib/news/stories";
import { fromWatInput } from "../time";
import type { ActionState } from "../types";
import { adminAction, bool, check, id, Invalid, ok, oneOf, optionalId, text } from "./util";

/** URL-safe web address from a title ("Civil 400L v 500L!" → "civil-400l-v-500l"). */
function newsSlug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const CATEGORIES = Object.keys(NEWS_CATEGORIES) as (keyof typeof NEWS_CATEGORIES)[];
// Web addresses already used by stories published in code (src/lib/news/stories.ts).
const CODE_IDS = new Set(STORIES.map((s) => s.id));

/*
 * Sports News published from the dashboard. Plain table writes as the signed-in admin: RLS allows ADMIN
 * only and the audit trigger records every change. Public pages see a post
 * as soon as it is published (the public data tag is invalidated).
 */

const done = (msg: string) => {
  revalidatePath("/admin/news", "layout");
  updateTag(PUBLIC_DATA_TAG);
  updateTag("sports-news");
  return ok(msg);
};

function fields(fd: FormData, existingPublishedAt: string | null) {
  const title = text(fd, "title", { label: "Title", required: true, max: 140 });
  if (title.length < 3) throw new Invalid("The title must be at least 3 characters.");
  const slug = newsSlug(text(fd, "slug", { label: "Web address", max: 90 }) || title);
  if (!slug) throw new Invalid("The web address needs letters or numbers.");
  if (CODE_IDS.has(slug)) throw new Invalid("That web address is already used by another story. Change the title or web address.");
  const publish = String(fd.get("intent") ?? "") === "publish";
  const when = String(fd.get("published_at") ?? "").trim();
  let published_at: string | null = existingPublishedAt;
  if (when) {
    published_at = fromWatInput(when);
    if (!published_at) throw new Invalid("Enter a valid publish date and time (campus time, WAT).");
  } else if (publish && !published_at) {
    published_at = new Date().toISOString();
  }
  return {
    title,
    slug,
    summary: text(fd, "summary", { label: "Summary", max: 300 }),
    body: text(fd, "body", { label: "Story", max: 20000 }),
    status: publish ? "PUBLISHED" : "DRAFT",
    published_at,
    pinned: bool(fd, "pinned"),
    category: oneOf(fd, "category", CATEGORIES, "category"),
    kind: oneOf(fd, "kind", ["report", "opinion"] as const, "type"),
    match_id: optionalId(fd, "match_id"),
    images: photos(fd),
    team_ids: teamIds(fd),
    competition_id: optionalId(fd, "competition_id"),
    seo_title: text(fd, "seo_title", { label: "SEO title", max: 70 }) || null,
    seo_description: text(fd, "seo_description", { label: "Meta description", max: 160 }) || null,
    player_ids: playerIds(fd),
  };
}

function photos(fd: FormData) {
  const list = parseNewsImages(fd.get("images"));
  if (list === null) throw new Invalid("Each photo needs a short description (alt text). Remove broken photos and try again.");
  return list;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function teamIds(fd: FormData) {
  const ids = [...new Set(fd.getAll("team_ids").map(String).filter((v) => UUID.test(v)))];
  if (ids.length > 10) throw new Invalid("Link at most 10 teams to one story.");
  return ids;
}

function playerIds(fd: FormData) {
  const ids = [...new Set(fd.getAll("player_ids").map(String).filter((v) => UUID.test(v)))];
  if (ids.length > 20) throw new Invalid("Link at most 20 players to one story.");
  return ids;
}

const slugTaken = (e: unknown) => typeof e === "object" && e !== null && "code" in e && (e as { code?: string }).code === "23505";

/** Tell IndexNow search engines about a published story and the pages that list it. */
async function pingPublishedStory(db: SupabaseClient, row: { status: string; slug: string; team_ids?: string[]; match_id?: string | null }, slug: string) {
  if (row.status !== "PUBLISHED") return;
  let teamPaths: string[] = [];
  if (row.team_ids?.length) {
    const { data } = await db.from("teams").select("id, slug").in("id", row.team_ids);
    teamPaths = ((data ?? []) as { id: string; slug: string | null }[]).map((t) => `/teams/${t.slug ?? t.id}`);
  }
  notifyIndexNow([`/news/${slug}`, "/news", "/", ...teamPaths, row.match_id ? `/matches/${row.match_id}` : null], "news published");
}

export async function createNews(_: ActionState, fd: FormData): Promise<ActionState> {
  let newId: string | null = null;
  const res = await adminAction(async ({ db }) => {
    const row = fields(fd, null);
    // Keep web addresses unique: civil-derby, civil-derby-2, …
    for (let n = 1; n <= 20; n++) {
      const slug = n === 1 ? row.slug : `${row.slug.slice(0, 85)}-${n}`;
      const { data, error } = await db.from("news_posts").insert({ ...row, slug }).select("id").single();
      if (!error) {
        newId = (data as { id: string }).id;
        await pingPublishedStory(db, row, slug).catch(() => undefined);
        return done(row.status === "PUBLISHED" ? "Story published." : "Draft saved.");
      }
      if (!slugTaken(error)) check({ data: null, error });
    }
    throw new Invalid("Choose a different web address.");
  });
  if (res?.ok && newId) redirect(`/admin/news/${newId}?saved=1`);
  return res;
}

export async function updateNews(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const postId = id(fd, "id", "Story");
    const current = check(await db.from("news_posts").select("published_at").eq("id", postId).single()) as { published_at: string | null };
    const row = fields(fd, current.published_at);
    const { error } = await db.from("news_posts").update(row).eq("id", postId);
    if (error && slugTaken(error)) throw new Invalid("Another story already uses that web address.");
    check({ data: null, error });
    await pingPublishedStory(db, row, row.slug).catch(() => undefined);
    return done(row.status === "PUBLISHED" ? "Story saved and published." : "Saved as a draft (not public).");
  });
}

export async function deleteNews(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await adminAction(async ({ db }) => {
    check(await db.from("news_posts").delete().eq("id", id(fd, "id", "Story")));
    return done("Story deleted.");
  });
  if (res?.ok) redirect("/admin/news");
  return res;
}

/**
 * "Create match report / preview": a DRAFT story built only from the match
 * record (teams, score, scorers, cards, form, earlier meetings), linked to the
 * match, both teams and the competition. The admin edits it before publishing.
 */
export async function createMatchDraft(_: ActionState, fd: FormData): Promise<ActionState> {
  let newId: string | null = null;
  const res = await adminAction(async ({ db }) => {
    const matchId = id(fd, "match_id", "Match");
    const kind = oneOf(fd, "kind", ["report", "preview"] as const, "draft type");
    const m = await getMatch(matchId);
    if (!m) throw new Invalid("That match is not public yet, so a draft cannot be built from it.");
    if (kind === "report" && m.status !== "FULL_TIME") throw new Invalid("A match report needs the full-time result.");
    const formOf = async (teamId: string) =>
      (await getMatches({ scope: "results", teamId }))
        .filter((x) => x.status === "FULL_TIME" && x.id !== m.id)
        .slice(0, 5)
        .map((x) => outcomeFor(x, teamId)!)
        .filter(Boolean);
    const [homeForm, awayForm, meetings] =
      kind === "preview"
        ? await Promise.all([formOf(m.homeTeamId), formOf(m.awayTeamId), getHeadToHead(m.homeTeamId, m.awayTeamId, { excludeMatchId: m.id, limit: 5 })])
        : [undefined, undefined, undefined];
    const side = (teamId: string): "home" | "away" => (teamId === m.homeTeamId ? "home" : "away");
    const draft = matchDraft(kind, {
      home: m.homeTeam.name,
      away: m.awayTeam.name,
      competition: m.competition.name,
      round: m.round,
      kickoffAt: m.kickoffAt,
      venue: m.venue?.name && !/to be confirmed/i.test(m.venue.name) ? m.venue.name : null,
      status: m.status,
      score: m.score,
      // Only when every goal is in the record with its real minute.
      halfTime: m.status === "FULL_TIME" ? (matchFactsOf(m, Date.now()).halfTime ?? null) : null,
      events: m.events.map((e) => ({ type: e.type, side: side(e.teamId), minute: e.minute, addedTime: e.addedTime, player: e.player.name ?? null })),
      homeForm,
      awayForm,
      meetings: meetings?.map((x) => ({ home: x.homeTeam.name, away: x.awayTeam.name, score: x.score ?? { home: 0, away: 0 }, date: x.kickoffAt })),
    });
    const base = newsSlug(draft.title) || "match-story";
    for (let n = 1; n <= 20; n++) {
      const slug = n === 1 ? base : `${base.slice(0, 85)}-${n}`;
      const { data, error } = await db
        .from("news_posts")
        .insert({
          title: draft.title.slice(0, 140),
          slug,
          summary: draft.summary,
          body: draft.body,
          status: "DRAFT",
          published_at: null,
          pinned: false,
          category: kind === "report" ? "MATCH_REPORT" : "COMPETITION",
          kind: "report",
          match_id: m.id,
          team_ids: [m.homeTeamId, m.awayTeamId],
          competition_id: m.competitionId,
        })
        .select("id")
        .single();
      if (!error) {
        newId = (data as { id: string }).id;
        return done("Draft created from the match record. Check it, add photos, then publish.");
      }
      if (!slugTaken(error)) check({ data: null, error });
    }
    throw new Invalid("Could not create the draft. Try again.");
  });
  if (res?.ok && newId) redirect(`/admin/news/${newId}?saved=1`);
  return res;
}
