/**
 * Supabase implementation of `SportsDataSource` — real public data.
 *
 * Reads run as the anonymous role with the publishable key (no cookies, no
 * session): RLS decides what the public may see (published competitions
 * only; no staff, audit or squad data). Match events come from the
 * `public_match_feed` RPC, which resolves shirt numbers without exposing
 * squads.
 *
 * Caching: reference data and fixture/result lists are served from Next's
 * data cache for a short window; anything that can be live (live scope,
 * today's matches, a single match) is always fetched fresh. Live pages then
 * keep themselves current through realtime (see src/lib/realtime).
 */
import { NO_RESULT_AFTER_MS } from "../../status";
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { dateKey } from "../../format";
import { supabaseEnv } from "../../supabase/env";
import { clockFromCanonical, type CanonicalMatch } from "../../operator/canonical";
import { elapsedSeconds } from "../../operator/clock";
import type { Competition, FormResult, ID, MatchDetail, MatchSummary, Sport, StandingRow, Team, Venue } from "../../types";
import { PUBLIC_DATA_TAG } from "../cacheTags";
import type { MatchPage, MatchQuery, MatchStub, SportsDataSource } from "../source";
import { sortEvents, toEvent, toLineups, toOfficials, toPublicClock, toPublicStatus, toStats } from "./map";
import { parseRegulations, parseSpecialRules } from "../../rules/special";
import { newsImageUrl } from "../../news/media";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

const REFERENCE_TTL = 300; // teams, competitions, venues, sports
const LIST_TTL = 30; // fixtures, results, standings
const TAG = PUBLIC_DATA_TAG;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function client(ttl: number | "fresh"): SupabaseClient {
  const env = supabaseEnv();
  if (!env.ok) throw new Error(`Public data source is not configured: ${env.error}`);
  const cachedFetch: typeof fetch = (input, init) =>
    fetch(input, ttl === "fresh" ? { ...init, cache: "no-store" } : { ...init, next: { revalidate: ttl, tags: [TAG] } });
  return createClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: cachedFetch },
  });
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Could not load ${what}: ${res.error.message}`);
  return res.data as T;
}

const TBC_VENUE: Venue = { id: "tbc", name: "Venue to be confirmed", shortName: "Venue TBC" };

function toTeam(t: any): Team {
  return {
    id: t.id,
    name: t.name,
    shortName: t.short_name,
    code: t.code,
    kind: t.kind === "DEPARTMENT" ? "department" : t.kind === "OTHER" ? "club" : "faculty",
    category: (t.category ?? "MEN").toLowerCase(),
    colors: { primary: t.color_primary, secondary: t.color_secondary },
    slug: t.slug ?? undefined,
    active: t.active !== false,
    ...(t.crest_path ? { crest: newsImageUrl(t.crest_path) } : {}),
  };
}

function toCompetition(c: any): Competition {
  return {
    id: c.id,
    sportId: c.sport_id,
    name: c.name,
    shortName: c.short_name,
    season: c.season?.name ?? "",
    // Group stages have tables too; only pure knockouts have none.
    format: c.format === "KNOCKOUT" ? "knockout" : "league",
    ...(c.half_seconds && c.half_seconds !== 2700 ? { halfSeconds: c.half_seconds } : {}),
    ...(c.special_rules ? { specialRules: parseSpecialRules(c.special_rules), regulations: parseRegulations(c.special_rules) } : {}),
    category: (c.category ?? "MEN").toLowerCase(),
    description: c.description ?? "",
    teamIds: (c.competition_entries ?? []).map((e: any) => e.team_id),
    ...(c.format === "GROUPS_KNOCKOUT" ? { hasGroups: true } : {}),
  };
}

function abandonedMinute(m: any): number | undefined {
  if (m.status !== "ABANDONED" || m.current_period == null) return undefined;
  const end = Date.parse(m.period_ended_at ?? m.finished_at ?? "");
  if (Number.isNaN(end)) return undefined;
  const clock = clockFromCanonical({ ...m, accumulated_pause_seconds: Number(m.accumulated_pause_seconds ?? 0) } as CanonicalMatch);
  return Math.floor(elapsedSeconds(clock, end) / 60) + 1;
}

/** Row fields a public match needs (canonical score + clock, never operator ids). */
export const MATCH_COLS = `id, competition_id, home_team_id, away_team_id, venue_id, scheduled_at, status, status_note,
  home_score, away_score, round_label, seq, current_period, period_started_at, period_ended_at,
  period_offset_seconds, half_seconds, et_half_seconds, clock_running, paused_at, accumulated_pause_seconds, stoppage_seconds, finished_at, special_rules`;

interface Refs {
  teams: Map<ID, Team>;
  competitions: Map<ID, Competition>;
  venues: Map<ID, Venue>;
}

function toSummary(m: any, refs: Refs): MatchSummary | null {
  const homeTeam = refs.teams.get(m.home_team_id);
  const awayTeam = refs.teams.get(m.away_team_id);
  const competition = refs.competitions.get(m.competition_id);
  if (!homeTeam || !awayTeam || !competition) return null; // not public (e.g. draft)
  const status = toPublicStatus(m.status);
  const started = status !== "SCHEDULED" && status !== "POSTPONED" && status !== "CANCELLED";
  const live = status === "LIVE_FIRST_HALF" || status === "LIVE_SECOND_HALF";
  return {
    id: m.id,
    competitionId: m.competition_id,
    homeTeamId: m.home_team_id,
    awayTeamId: m.away_team_id,
    venueId: m.venue_id ?? TBC_VENUE.id,
    kickoffAt: m.scheduled_at,
    status,
    score: started ? { home: m.home_score, away: m.away_score } : null,
    round: m.round_label || competition.shortName,
    periodStartedAt: live ? m.period_started_at : null,
    statusNote: m.status_note ?? undefined,
    abandonedMinute: abandonedMinute(m),
    seq: Number(m.seq ?? 0),
    clock: toPublicClock(m),
    homeTeam,
    awayTeam,
    competition,
    venue: (m.venue_id && refs.venues.get(m.venue_id)) || TBC_VENUE,
  };
}

/**
 * Rows that point at a team or competition the cached reference data does not
 * know yet (created in the last few minutes). Without a refresh those matches
 * would silently vanish from lists and their pages would 404 until the cache
 * expired, so callers reload the references once, uncached.
 */
function refsMissFor(rows: any[], refs: Refs): boolean {
  return rows.some((m) => !refs.teams.has(m.home_team_id) || !refs.teams.has(m.away_team_id) || !refs.competitions.has(m.competition_id));
}

async function refsCovering(rows: any[], refs: Refs): Promise<Refs> {
  return refsMissFor(rows, refs) ? loadRefs(true) : refs;
}

// ── reference data (cached) ──────────────────────────────────────────────────
async function loadRefs(fresh = false): Promise<Refs> {
  const db = client(fresh ? "fresh" : REFERENCE_TTL);
  const TEAM_COLS = "id, name, short_name, code, kind, category, color_primary, color_secondary, slug, active";
  const [teamsWithCrests, competitions, venues] = await Promise.all([
    db.from("teams").select(`${TEAM_COLS}, crest_path`).order("name"),
    db
      .from("competitions")
      .select("id, sport_id, name, short_name, format, category, description, created_at, half_seconds, special_rules, season:seasons(name), competition_entries(team_id)")
      .order("created_at"),
    db.from("venues").select("id, name, short_name").order("name"),
  ]);
  // Databases without the crest column yet (42703) still load every team.
  const teams = teamsWithCrests.error?.code === "42703" ? await db.from("teams").select(TEAM_COLS).order("name") : teamsWithCrests;
  return {
    teams: new Map((must(teams, "teams") as any[]).map((t) => [t.id, toTeam(t)])),
    competitions: new Map((must(competitions, "competitions") as any[]).map((c) => [c.id, toCompetition(c)])),
    venues: new Map((must(venues, "venues") as any[]).map((v) => [v.id, { id: v.id, name: v.name, shortName: v.short_name }])),
  };
}

// ── campus-day helpers (WAT, UTC+1) ──────────────────────────────────────────
const WAT_MS = 3_600_000;
const dayStartIso = (key: string) => new Date(Date.parse(`${key}T00:00:00Z`) - WAT_MS).toISOString();
const dayEndIso = (key: string) => new Date(Date.parse(`${key}T00:00:00Z`) - WAT_MS + 86_400_000).toISOString();

const LIVE = ["1H", "HT", "2H"];
const DISRUPTED = "(POSTPONED,CANCELLED,ABANDONED)";
const DEFAULT_LIMIT = 200;

/** Anything that can be live (or change minute to minute) is always read fresh. */
function mustBeFresh(q: MatchQuery): boolean {
  const scope = q.scope ?? "all";
  return scope === "live" || q.date === dateKey(Date.now()) || (scope === "all" && !q.date);
}

/** A match list query: filters and order, without a limit. */
function matchList<T extends string>(db: SupabaseClient, cols: T, q: MatchQuery, count?: "exact") {
  const scope = q.scope ?? "all";
  const today = dateKey(Date.now());
  let query = db.from("matches").select(cols, count ? { count } : undefined);
  if (scope === "live") query = query.in("status", LIVE);
  // A fixture still SCHEDULED well after kick-off has no result: it is not upcoming, it is listed with results as "No result".
  // Rounded to 5 minutes: with the exact time in the request, no two reads were alike and nothing was ever cached.
  const noResultBefore = new Date(Math.floor((Date.now() - NO_RESULT_AFTER_MS) / 300_000) * 300_000).toISOString();
  if (scope === "upcoming")
    query = query.or(`and(status.eq.SCHEDULED,scheduled_at.gte.${noResultBefore}),and(status.in.${DISRUPTED},scheduled_at.gte.${dayStartIso(today)})`);
  if (scope === "results")
    query = query.or(`status.eq.FT,and(status.eq.SCHEDULED,scheduled_at.lt.${noResultBefore}),and(status.in.${DISRUPTED},scheduled_at.lt.${dayStartIso(today)})`);
  if (q.competitionId) query = UUID.test(q.competitionId) ? query.eq("competition_id", q.competitionId) : query.eq("id", "00000000-0000-0000-0000-000000000000");
  if (q.teamId) query = UUID.test(q.teamId) ? query.or(`home_team_id.eq.${q.teamId},away_team_id.eq.${q.teamId}`) : query.eq("id", "00000000-0000-0000-0000-000000000000");
  if (q.ids) query = query.in("id", q.ids.filter((i) => UUID.test(i)));
  if (q.date) query = query.gte("scheduled_at", dayStartIso(q.date)).lt("scheduled_at", dayEndIso(q.date));
  return query.order("scheduled_at", { ascending: scope !== "results" }).order("id");
}

async function toSummaries(list: any[], cached: Refs): Promise<MatchSummary[]> {
  const refs = await refsCovering(list, cached);
  return list.map((m) => toSummary(m, refs)).filter((m): m is MatchSummary => m !== null);
}

async function queryMatches(q: MatchQuery): Promise<MatchSummary[]> {
  const db = client(mustBeFresh(q) ? "fresh" : LIST_TTL);
  const [rows, cached] = await Promise.all([matchList(db, MATCH_COLS, q).limit(q.limit ?? DEFAULT_LIMIT), loadRefs()]);
  return toSummaries(must(rows, "matches") as any[], cached);
}

/** One page of a list. Only that page's rows leave the database, however long the history gets. */
async function queryMatchPage(q: MatchQuery, page: number, size: number): Promise<MatchPage> {
  const db = client(mustBeFresh(q) ? "fresh" : LIST_TTL);
  const from = (page - 1) * size;
  const [rows, cached] = await Promise.all([matchList(db, MATCH_COLS, q, "exact").range(from, from + size - 1), loadRefs()]);
  // Past the last page (an old link): PostgREST answers 416, not an outage.
  if (rows.error?.code === "PGRST103") return { items: [], total: (page - 1) * size };
  return { items: await toSummaries(must(rows, "matches") as any[], cached), total: rows.count ?? 0 };
}

async function formFor(competitionId: ID): Promise<Map<ID, FormResult[]>> {
  const db = client(LIST_TTL);
  const rows = must(
    await db
      .from("matches")
      .select("id, home_team_id, away_team_id, home_score, away_score, scheduled_at")
      .eq("competition_id", competitionId)
      .eq("status", "FT")
      .order("scheduled_at", { ascending: false })
      .limit(500),
    "form",
  ) as any[];
  const form = new Map<ID, FormResult[]>();
  for (const m of rows) {
    for (const [team, own, other] of [
      [m.home_team_id, m.home_score, m.away_score],
      [m.away_team_id, m.away_score, m.home_score],
    ] as [ID, number, number][]) {
      const list = form.get(team) ?? [];
      if (list.length < 5) list.unshift({ matchId: m.id, outcome: own > other ? "W" : own < other ? "L" : "D" });
      form.set(team, list);
    }
  }
  return form;
}

export const supabaseDataSource: SportsDataSource = {
  now: () => Date.now(),

  async getSports(): Promise<Sport[]> {
    const rows = must(await client(REFERENCE_TTL).from("sports").select("id, code, name, active").order("name"), "sports") as any[];
    return rows.map((s) => ({ id: s.id, name: s.name, slug: s.code, status: s.active ? "active" : "coming_soon" }));
  },

  async getCompetitions() {
    return [...(await loadRefs()).competitions.values()];
  },

  async getCompetition(id) {
    if (!UUID.test(id)) return null;
    return (await loadRefs()).competitions.get(id) ?? (await loadRefs(true)).competitions.get(id) ?? null;
  },

  async getTeams() {
    return [...(await loadRefs()).teams.values()];
  },

  async getTeam(idOrSlug) {
    const find = (teams: Map<ID, Team>) => {
      if (UUID.test(idOrSlug)) return teams.get(idOrSlug) ?? null;
      const slug = idOrSlug.toLowerCase();
      for (const t of teams.values()) if (t.slug === slug) return t;
      return null;
    };
    // A team created in the last few minutes is not in the cached list yet: check once, uncached.
    return find((await loadRefs()).teams) ?? find((await loadRefs(true)).teams);
  },

  getMatches: (query = {}) => queryMatches(query),

  getMatchPage: queryMatchPage,

  async getMatchIndex(scope) {
    const rows = must(await matchList(client(LIST_TTL * 2), "scheduled_at, competition_id", { scope }).limit(1000), "match dates") as any[];
    return rows.map((m): MatchStub => ({ kickoffAt: m.scheduled_at, competitionId: m.competition_id }));
  },

  async getMatch(id, options) {
    if (!UUID.test(id)) return null;
    const db = client(options?.maxAgeSeconds ? options.maxAgeSeconds : "fresh");
    const [row, feed, cached] = await Promise.all([
      db.from("matches").select(MATCH_COLS).eq("id", id).maybeSingle(),
      db.rpc("public_match_feed", { p_match_id: id }),
      loadRefs(),
    ]);
    const m = must(row, "match");
    const f = must(feed, "match events") as any;
    if (!m || !f) return null;
    const refs = await refsCovering([m], cached);
    // The feed's match row is the canonical state at the time events were read.
    const summary = toSummary({ ...m, ...f.match }, refs);
    if (!summary) return null;
    const detail: MatchDetail = {
      ...summary,
      events: sortEvents((f.events as any[]).filter((e) => !e.voided).map((e) => toEvent(e, id))),
      lineups: toLineups(f.lineups),
      isDemo: Boolean(f.match?.is_demo),
      stats: toStats(f.stats, summary.homeTeamId, summary.awayTeamId),
      officials: toOfficials(f.match?.officials),
      finishedAt: f.match?.finished_at ?? m.finished_at ?? null,
    };
    return detail;
  },

  async getSquad(teamId) {
    if (!UUID.test(teamId)) return [];
    const rows = must(await client(LIST_TTL).rpc("public_team_squad", { p_team_id: teamId }), "squad") as any[];
    return (rows ?? []).map((r) => ({
      name: r.player_name,
      shirtNumber: Number(r.shirt_number),
      position: r.player_position ?? null,
      captain: r.is_captain === true,
    }));
  },

  async getTopScorers(competitionId) {
    if (!UUID.test(competitionId)) return [];
    const rows = must(await client(LIST_TTL).rpc("public_top_scorers", { p_competition_id: competitionId }), "top scorers") as any[];
    return (rows ?? []).map((r) => ({
      rank: Number(r.rank),
      playerName: r.player_name ?? null,
      teamId: r.team_id,
      teamName: r.team_name,
      teamShortName: r.team_short_name,
      goals: Number(r.goals),
    }));
  },

  async getStandings(competitionId) {
    if (!UUID.test(competitionId)) return [];
    const refs = await loadRefs();
    const competition = refs.competitions.get(competitionId);
    if (!competition || competition.format !== "league") return [];
    const [rows, form, groups] = await Promise.all([
      client(LIST_TTL)
        .from("standings")
        .select("team_id, group_id, played, wins, draws, losses, goals_for, goals_against, goal_difference, points, rank")
        .eq("competition_id", competitionId)
        .order("group_id", { nullsFirst: true })
        .order("rank"),
      formFor(competitionId),
      competition.hasGroups
        ? client(LIST_TTL).from("competition_groups").select("id, name")
        : Promise.resolve({ data: [], error: null }),
    ]);
    const groupName = new Map<string, string>((must(groups, "competition groups") as any[]).map((g) => [g.id, g.name]));
    const list = (must(rows, "standings") as any[]).slice();
    // Group tables in group-name order (A, B…); ranks are within each group.
    if (groupName.size > 0) {
      list.sort((a, b) => (groupName.get(a.group_id) ?? "").localeCompare(groupName.get(b.group_id) ?? "") || a.rank - b.rank);
    }
    return list
      .map((s): StandingRow | null => {
        const team = refs.teams.get(s.team_id);
        if (!team) return null;
        return {
          competitionId,
          teamId: s.team_id,
          position: s.rank,
          played: s.played,
          won: s.wins,
          drawn: s.draws,
          lost: s.losses,
          goalsFor: s.goals_for,
          goalsAgainst: s.goals_against,
          goalDifference: s.goal_difference,
          points: s.points,
          form: form.get(s.team_id) ?? [],
          team,
          ...(s.group_id && groupName.has(s.group_id) ? { group: groupName.get(s.group_id) } : {}),
        };
      })
      .filter((s): s is StandingRow => s !== null);
  },

  async getHeadToHead(teamA, teamB, options = {}) {
    if (!UUID.test(teamA) || !UUID.test(teamB)) return [];
    const db = client(LIST_TTL);
    const [rows, refs] = await Promise.all([
      db
        .from("matches")
        .select(MATCH_COLS)
        .eq("status", "FT")
        .or(`and(home_team_id.eq.${teamA},away_team_id.eq.${teamB}),and(home_team_id.eq.${teamB},away_team_id.eq.${teamA})`)
        .order("scheduled_at", { ascending: false })
        .limit((options.limit ?? 10) + 1),
      loadRefs(),
    ]);
    return (must(rows, "head-to-head") as any[])
      .filter((m) => m.id !== options.excludeMatchId)
      .slice(0, options.limit ?? 10)
      .map((m) => toSummary(m, refs))
      .filter((m): m is MatchSummary => m !== null);
  },
};

/** Teams registered for the current season (active squad), so fans can follow them before their first fixture. */
export async function registeredTeamIds(): Promise<string[]> {
  const res = await client(REFERENCE_TTL).rpc("public_registered_teams"); // changes about once a season
  if (res.error) return []; // older database without the function: no extra teams
  return ((res.data ?? []) as unknown[]).map((r) => (typeof r === "string" ? r : String((r as Record<string, unknown>).public_registered_teams)));
}

/**
 * Public matches for the sitemap: id and last change only. Demo matches live
 * in draft competitions, which the database already hides from the public.
 */
export async function sitemapMatches(): Promise<{ id: string; updatedAt: string; teamIds: string[] }[]> {
  const res = await client(LIST_TTL)
    .from("matches")
    .select("id, updated_at, home_team_id, away_team_id")
    .order("scheduled_at", { ascending: false })
    .limit(5000);
  if (res.error) throw new Error(`Could not load matches for the sitemap: ${res.error.message}`);
  return ((res.data ?? []) as { id: string; updated_at: string; home_team_id: string; away_team_id: string }[]).map((m) => ({
    id: m.id,
    updatedAt: m.updated_at,
    teamIds: [m.home_team_id, m.away_team_id],
  }));
}

export interface PlayerHit {
  name: string;
  shirt: number;
  teamId: string;
}

/** Players by name: only what team pages already show (current squads, cleared players). */
export async function searchPlayers(q: string): Promise<PlayerHit[]> {
  const res = await client(LIST_TTL).rpc("public_search_players", { p_q: q, p_limit: 20 });
  if (res.error) return [];
  return ((res.data ?? []) as { player_name: string; shirt_number: number; team_id: string }[]).map((r) => ({
    name: r.player_name,
    shirt: r.shirt_number,
    teamId: r.team_id,
  }));
}

export interface MatchRef {
  competitionId: string;
  homeTeamId: string;
  awayTeamId: string;
}

/** Which teams and competition these matches belong to (labels and links on news and media). Cached; empty on failure. */
export async function matchRefs(ids: string[]): Promise<Map<string, MatchRef>> {
  const wanted = [...new Set(ids.filter((i) => UUID.test(i)))].sort();
  if (wanted.length === 0) return new Map();
  const res = await client(REFERENCE_TTL).from("matches").select("id, competition_id, home_team_id, away_team_id").in("id", wanted);
  return new Map(((res.data ?? []) as any[]).map((m) => [m.id, { competitionId: m.competition_id, homeTeamId: m.home_team_id, awayTeamId: m.away_team_id }]));
}

/** Public follower count of a team (a number only). */
export async function teamFollowerCount(teamId: string): Promise<number | null> {
  if (!UUID.test(teamId)) return null;
  const res = await client(LIST_TTL).rpc("public_team_followers", { p_team_id: teamId });
  return res.error ? null : Number(res.data ?? 0);
}

/** Homepage countdown chosen in the admin dashboard: undefined when none was ever set (or the table is missing), null when switched off. */
export async function featuredMatchSetting(): Promise<unknown> {
  const res = await client(LIST_TTL).from("site_settings").select("value").eq("key", "featured_match").maybeSingle();
  if (res.error || !res.data) return undefined;
  return (res.data as { value: unknown }).value;
}

/** Identified assisters in a competition (open-play goals only). Empty on older databases. */
export async function topAssists(competitionId: string): Promise<{ rank: number; playerName: string | null; teamShortName: string; assists: number }[]> {
  if (!UUID.test(competitionId)) return [];
  const res = await client(LIST_TTL).rpc("public_top_assists", { p_competition_id: competitionId });
  if (res.error) return [];
  return ((res.data ?? []) as { rank: number; player_name: string | null; team_short_name: string; assists: number }[]).map((r) => ({
    rank: Number(r.rank), playerName: r.player_name ?? null, teamShortName: r.team_short_name, assists: Number(r.assists),
  }));
}

/** Goals and penalties in finished matches that have no scorer. */
export async function unnamedGoals(competitionId: string): Promise<number> {
  if (!UUID.test(competitionId)) return 0;
  const res = await client(LIST_TTL)
    .from("match_events")
    .select("id, match:matches!inner(status, competition_id)")
    .eq("match.competition_id", competitionId)
    .eq("match.status", "FT")
    .is("player_id", null)
    .in("type", ["GOAL", "PENALTY_GOAL"])
    .is("voided_at", null)
    .limit(1000);
  return res.data?.length ?? 0;
}

import { isMissingFunction as missingFunction } from "../../player-gate";

/**
 * Every player with a public profile (same rule as public squad lists).
 * Empty only when the database has no such function yet; any other failure
 * throws, so callers never mistake an outage for "no players".
 */
export async function playerIndex(): Promise<import("../../players").PublicPlayer[]> {
  // PostgREST returns at most 1,000 rows per request: page through so the
  // directory, search and sitemap never silently drop players past the first 1,000.
  const PAGE = 1000;
  // Squad data: admin player/squad changes clear the public cache tag at once, so 5 minutes is safe.
  const db = client(REFERENCE_TTL);
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const res = await db.rpc("public_player_index").order("player_id").order("team_id").range(from, from + PAGE - 1);
    if (missingFunction(res.error)) return [];
    if (res.error) throw new Error(`Could not load public players: ${res.error.message}`);
    const page = (res.data ?? []) as any[];
    rows.push(...page);
    if (page.length < PAGE || from > 50_000) break;
  }
  return rows.map((r) => ({
    id: r.player_id,
    name: r.player_name,
    teamId: r.team_id,
    shirtNumber: r.shirt_number == null ? null : Number(r.shirt_number),
    position: r.player_position ?? null,
    captain: Boolean(r.is_captain),
    lastActivityAt: r.last_activity_at ?? null,
  }));
}

export interface PlayerProfileData {
  id: string;
  name: string;
  teams: { teamId: string; shirtNumber: number | null; position: string | null; captain: boolean }[];
  totals: { appearances: number; starts: number; subAppearances: number; goals: number; penaltyGoals: number; assists: number; yellowCards: number; redCards: number };
  byCompetition: { competitionId: string; appearances: number; goals: number; assists: number; yellowCards: number; redCards: number }[];
  matches: {
    matchId: string; competitionId: string; kickoffAt: string; status: string; teamId: string | null;
    homeTeamId: string; awayTeamId: string; homeScore: number | null; awayScore: number | null;
    started: boolean; cameOn: boolean; goals: number; assists: number; yellowCards: number; redCards: number;
  }[];
}

/** Jersey names of public players, by "teamId:shirt" and by player id. Empty if the database has no such function yet. */
export async function jerseyNames(teamIds: string[]): Promise<{ byShirt: Record<string, string>; byPlayer: Record<string, string> }> {
  const out = { byShirt: {} as Record<string, string>, byPlayer: {} as Record<string, string> };
  const ids = teamIds.filter((t) => UUID.test(t));
  if (ids.length === 0) return out;
  const res = await client(LIST_TTL).rpc("public_jersey_names", { p_team_ids: ids });
  if (missingFunction(res.error)) return out;
  if (res.error) throw new Error(`Could not load jersey names: ${res.error.message}`);
  for (const r of (res.data ?? []) as { team_id: string; shirt_number: number | null; player_id: string; jersey_name: string }[]) {
    if (r.shirt_number != null) out.byShirt[`${r.team_id}:${r.shirt_number}`] = r.jersey_name;
    out.byPlayer[r.player_id] = r.jersey_name;
  }
  return out;
}

/** One public player's profile and recorded statistics; null only when the player is not public or unknown. Throws on failure. */
export async function playerProfile(playerId: string): Promise<PlayerProfileData | null> {
  if (!UUID.test(playerId)) return null;
  const res = await client(LIST_TTL).rpc("public_player_profile", { p_player_id: playerId });
  if (missingFunction(res.error)) return null;
  if (res.error) throw new Error(`Could not load player profile: ${res.error.message}`);
  if (!res.data) return null;
  const d = res.data as any;
  const n = (v: unknown) => Number(v ?? 0);
  return {
    id: d.player_id,
    name: d.name,
    teams: ((d.teams ?? []) as any[]).map((t) => ({ teamId: t.team_id, shirtNumber: t.shirt_number ?? null, position: t.position ?? null, captain: Boolean(t.is_captain) })),
    totals: {
      appearances: n(d.totals?.appearances), starts: n(d.totals?.starts), subAppearances: n(d.totals?.sub_appearances),
      goals: n(d.totals?.goals), penaltyGoals: n(d.totals?.penalty_goals), assists: n(d.totals?.assists),
      yellowCards: n(d.totals?.yellow_cards), redCards: n(d.totals?.red_cards),
    },
    byCompetition: ((d.by_competition ?? []) as any[]).map((c) => ({
      competitionId: c.competition_id, appearances: n(c.appearances), goals: n(c.goals), assists: n(c.assists), yellowCards: n(c.yellow_cards), redCards: n(c.red_cards),
    })),
    matches: ((d.matches ?? []) as any[]).map((m) => ({
      matchId: m.match_id, competitionId: m.competition_id, kickoffAt: m.kickoff_at, status: m.status, teamId: m.team_id ?? null,
      homeTeamId: m.home_team_id, awayTeamId: m.away_team_id, homeScore: m.home_score ?? null, awayScore: m.away_score ?? null,
      started: Boolean(m.started), cameOn: Boolean(m.came_on), goals: n(m.goals), assists: n(m.assists), yellowCards: n(m.yellow_cards), redCards: n(m.red_cards),
    })),
  };
}
