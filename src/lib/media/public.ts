import "server-only";
import { createClient } from "@supabase/supabase-js";
import { DATA_SOURCE_KIND } from "@/lib/data";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { supabaseEnv } from "@/lib/supabase/env";
import { brandFor } from "@/lib/competition-brands";
import { mediaPublicUrl, MEDIA_PAGE_SIZE, videoProvider, type MediaKind, type PublicPhoto } from "./core";
import type { Publisher } from "./publisher";
import { MEDIA_TAG } from "./tags";

/*
 * Public Media Centre reads. They run as the anonymous role: RLS returns only
 * PUBLISHED items and the column grants hide everything private (upload
 * paths, notes, editor feedback). Cached for 2 minutes and invalidated by
 * editorial actions (tag media-centre). Fail-safe: errors → empty lists.
 */

const TTL = 120;
const COLUMNS =
  "id, kind, category, title, description, team_id, match_id, competition_id, player_ids, video_provider, video_id, public_video, publisher, team_ids, public_photos, credit, featured, slug, published_at, updated_at, team:teams(id, name, short_name, slug, crest_path), competition:competitions(id, name, short_name)";

export interface MediaPhoto { src: string; thumb: string; width: number; height: number; alt: string; caption?: string }

/** A video file served by us (short clips uploaded by an administrator). */
export interface MediaVideo { src: string; width: number; height: number; duration: number }

export interface MediaCard {
  id: string;
  slug: string;
  kind: Exclude<MediaKind, "STORY">;
  category: string;
  title: string;
  description: string;
  publisher: Publisher;
  /** The team that published it; null for EKSU Sports Hub's own posts. */
  teamId: string | null;
  /** Teams an EKSU Sports Hub post is about. */
  taggedTeamIds: string[];
  team: { id: string; name: string; shortName: string; slug: string | null; crestPath: string | null } | null;
  matchId: string | null;
  competitionId: string | null;
  competition: { id: string; name: string; shortName: string | null } | null;
  playerIds: string[];
  videoProvider: string | null;
  videoId: string | null;
  video: MediaVideo | null;
  photos: MediaPhoto[];
  cover: string | null;
  credit: string;
  featured: boolean;
  publishedAt: string;
  updatedAt: string;
}

function client() {
  const env = supabaseEnv();
  if (DATA_SOURCE_KIND !== "live" || !env.ok) return null;
  return createClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: TTL, tags: [MEDIA_TAG, PUBLIC_DATA_TAG] } }) },
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */
function toCard(r: any): MediaCard {
  const photos: MediaPhoto[] = (Array.isArray(r.public_photos) ? (r.public_photos as PublicPhoto[]) : []).map((p) => ({
    src: mediaPublicUrl(p.path),
    thumb: mediaPublicUrl(p.thumb),
    width: Number(p.width) || 1600,
    height: Number(p.height) || 1067,
    alt: p.alt || p.caption || r.title,
    ...(p.caption ? { caption: p.caption } : {}),
  }));
  const vp = videoProvider(r.video_provider);
  const team = Array.isArray(r.team) ? r.team[0] : r.team;
  const comp = Array.isArray(r.competition) ? r.competition[0] : r.competition;
  return {
    id: r.id,
    slug: r.slug,
    kind: r.kind,
    category: r.category,
    title: r.title,
    description: r.description ?? "",
    publisher: r.publisher === "PLATFORM" ? "PLATFORM" : "TEAM",
    teamId: r.team_id,
    taggedTeamIds: r.team_ids ?? [],
    team: team ? { id: team.id, name: team.name, shortName: team.short_name, slug: team.slug, crestPath: team.crest_path } : null,
    matchId: r.match_id,
    competitionId: r.competition_id,
    competition: comp ? { id: comp.id, name: brandFor(comp.id)?.media?.label ?? comp.name, shortName: comp.short_name } : null,
    playerIds: r.player_ids ?? [],
    videoProvider: r.video_provider,
    videoId: r.video_id,
    video: r.public_video?.path
      ? { src: mediaPublicUrl(r.public_video.path), width: Number(r.public_video.width) || 1920, height: Number(r.public_video.height) || 1080, duration: Number(r.public_video.duration) || 0 }
      : null,
    photos,
    cover: vp && r.video_id ? vp.thumbnail(r.video_id) : (photos[0]?.thumb ?? null),
    credit: r.credit ?? "",
    featured: Boolean(r.featured),
    publishedAt: r.published_at,
    updatedAt: r.updated_at,
  };
}

export interface MediaFilter {
  kind?: "PHOTOS" | "VIDEO";
  /** Published by this team, or tagged with it. */
  teamId?: string;
  publisher?: Publisher;
  competitionId?: string;
  matchId?: string;
  playerId?: string;
}

export async function listMedia(filter: MediaFilter = {}, page = 1, size = MEDIA_PAGE_SIZE): Promise<{ items: MediaCard[]; hasMore: boolean; total: number; ok: boolean }> {
  const db = client();
  if (!db) return { items: [], hasMore: false, total: 0, ok: true };
  try {
    let q = db.from("media_items").select(COLUMNS, { count: "exact" }).eq("status", "PUBLISHED");
    if (filter.kind) q = q.eq("kind", filter.kind);
    if (filter.teamId) q = q.or(`team_id.eq.${filter.teamId},team_ids.cs.{${filter.teamId}}`);
    if (filter.publisher) q = q.eq("publisher", filter.publisher);
    if (filter.competitionId) q = q.eq("competition_id", filter.competitionId);
    if (filter.matchId) q = q.eq("match_id", filter.matchId);
    if (filter.playerId) q = q.contains("player_ids", [filter.playerId]);
    const from = (page - 1) * size;
    const { data, error, count } = await q.order("published_at", { ascending: false }).order("id").range(from, from + size - 1);
    if (error?.code === "PGRST103") return { items: [], hasMore: false, total: from, ok: true }; // past the last page
    if (error) throw error;
    const total = count ?? 0;
    return { items: (data ?? []).map(toCard), hasMore: total > from + size, total, ok: true };
  } catch (e) {
    console.error("[media] list unavailable:", e instanceof Error ? e.message : e);
    return { items: [], hasMore: false, total: 0, ok: false };
  }
}

export async function getMediaBySlug(slug: string): Promise<MediaCard | null> {
  const db = client();
  if (!db || !/^[a-z0-9-]{3,120}$/.test(slug)) return null;
  const { data, error } = await db.from("media_items").select(COLUMNS).eq("status", "PUBLISHED").eq("slug", slug).maybeSingle();
  if (error) {
    console.error("[media] item unavailable:", error.message);
    throw new Error("Media temporarily unavailable");
  }
  return data ? toCard(data) : null;
}

export async function featuredMedia(): Promise<MediaCard | null> {
  const db = client();
  if (!db) return null;
  try {
    const { data } = await db.from("media_items").select(COLUMNS).eq("status", "PUBLISHED").eq("featured", true).order("published_at", { ascending: false }).limit(1);
    return data?.[0] ? toCard(data[0]) : null;
  } catch {
    return null;
  }
}

/** Same match, then same team, then same competition; newest first, without the item itself. */
export async function relatedMedia(item: MediaCard, limit = 6): Promise<MediaCard[]> {
  const seen = new Set([item.id]);
  const out: MediaCard[] = [];
  const add = (list: MediaCard[]) => list.forEach((m) => !seen.has(m.id) && out.length < limit && (seen.add(m.id), out.push(m)));
  if (item.matchId) add((await listMedia({ matchId: item.matchId }, 1, limit + 1)).items);
  if (item.taggedTeamIds[0] && out.length < limit) add((await listMedia({ teamId: item.taggedTeamIds[0] }, 1, limit + 1)).items);
  if (item.teamId && out.length < limit) add((await listMedia({ teamId: item.teamId }, 1, limit + 1)).items);
  if (item.competitionId && out.length < limit) add((await listMedia({ competitionId: item.competitionId }, 1, limit + 1)).items);
  if (out.length < limit) add((await listMedia({}, 1, limit + 1)).items);
  return out;
}

/** Slugs + dates for the sitemap. */
export async function mediaSitemapEntries(): Promise<{ slug: string; updatedAt: string }[]> {
  const db = client();
  if (!db) return [];
  try {
    const { data } = await db.from("media_items").select("slug, updated_at").eq("status", "PUBLISHED").order("published_at", { ascending: false }).limit(2000);
    return (data ?? []).map((r: any) => ({ slug: r.slug, updatedAt: r.updated_at }));
  } catch {
    return [];
  }
}

/** Competitions and teams that have published media (filters on /media). */
export async function mediaFacets(): Promise<{ teams: { id: string; name: string }[]; competitions: { id: string; name: string }[] }> {
  const db = client();
  if (!db) return { teams: [], competitions: [] };
  try {
    const { data } = await db.from("media_items").select("team:teams(id, name), competition:competitions(id, name)").eq("status", "PUBLISHED").limit(1000);
    const teams = new Map<string, string>();
    const comps = new Map<string, string>();
    for (const r of (data ?? []) as any[]) {
      const t = Array.isArray(r.team) ? r.team[0] : r.team;
      const c = Array.isArray(r.competition) ? r.competition[0] : r.competition;
      if (t) teams.set(t.id, t.name);
      if (c) comps.set(c.id, brandFor(c.id)?.media?.label ?? c.name);
    }
    const sort = (m: Map<string, string>) => [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
    return { teams: sort(teams), competitions: sort(comps) };
  } catch {
    return { teams: [], competitions: [] };
  }
}
