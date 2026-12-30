import "server-only";
import { connection } from "next/server";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { PUBLIC_DATA_TAG } from "./cacheTags";
import { applyLiveMatches } from "../live-standings";
import { publicDataConfig } from "./config";
import { mockDataSource } from "./mock";
import type { SportsDataSource } from "./source";
import { featuredMatchSetting, jerseyNames, matchRefs, playerIndex, playerProfile, registeredTeamIds, searchPlayers as searchPlayersLive, sitemapMatches, supabaseDataSource, teamFollowerCount, topAssists, unnamedGoals, type PlayerHit, type MatchRef, type PlayerProfileData } from "./supabase";
import { buildDirectory, type PlayerDirectory } from "../players";

export type { MatchPage, MatchQuery, MatchScope, MatchStub, SportsDataSource } from "./source";

/**
 * The active data source (see ./config — explicit, never a silent mock
 * fallback in production). Pages and components only talk to the functions
 * below.
 */
const failing = (error: string): SportsDataSource =>
  new Proxy({} as SportsDataSource, {
    get: (_, key) => (key === "now" ? () => Date.now() : () => Promise.reject(new Error(error))),
  });

const config = publicDataConfig();
const source: SportsDataSource =
  config.kind === "supabase" ? supabaseDataSource : config.kind === "mock" ? mockDataSource : failing(config.error);

/**
 * Match data is time-sensitive, so every read waits for a real request rather
 * than being frozen into the static build.
 */
async function requestTime(): Promise<number> {
  await connection();
  return source.now();
}

export const getNow = requestTime;

export async function getSports() {
  await connection();
  return source.getSports();
}

export async function getCompetitions() {
  await connection();
  return source.getCompetitions();
}

export async function getCompetition(id: string) {
  await connection();
  return source.getCompetition(id);
}

export async function getTeams() {
  await connection();
  return source.getTeams();
}

export async function getTeam(id: string) {
  await connection();
  return source.getTeam(id);
}

type MatchQueryArg = Parameters<SportsDataSource["getMatches"]>[0];

/**
 * Identical match-list reads within one request share a single database call
 * (the header's live badge, the page and the live table all ask for live
 * matches). Keyed by the query's JSON; React's cache lasts for one request only.
 */
const matchesByKey = cache(async (key: string) => {
  await connection();
  return source.getMatches(JSON.parse(key) as MatchQueryArg);
});

export function getMatches(query?: MatchQueryArg) {
  const q = query ?? {};
  const key = JSON.stringify(Object.keys(q).sort().reduce<Record<string, unknown>>((o, k) => ((o[k] = (q as Record<string, unknown>)[k]), o), {}));
  // A fresh array per caller: one caller sorting in place cannot reorder another's list.
  return matchesByKey(key).then((list) => list.slice());
}

/** One page of fixtures or results (page numbers start at 1), with the total. */
export async function getMatchPage(...args: Parameters<SportsDataSource["getMatchPage"]>) {
  await connection();
  return source.getMatchPage(...args);
}

/** Dates and competitions of up to 1,000 matches: the matchday strip and filter chips. */
export async function getMatchIndex(...args: Parameters<SportsDataSource["getMatchIndex"]>) {
  await connection();
  return source.getMatchIndex(...args);
}

/** Teams and competition of the given matches, for labels and links. Never throws. */
export async function getMatchRefs(ids: string[]): Promise<Map<string, MatchRef>> {
  if (config.kind !== "supabase") return new Map();
  await connection();
  return matchRefs(ids).catch(() => new Map());
}

/**
 * One match, always fresh (it may be live). Deduplicated per request: the page
 * and its metadata share one database read instead of two.
 */
export const getMatch = cache(async (id: string) => {
  await connection();
  return source.getMatch(id);
});

/**
 * A match read as history (predicted line-ups, "last line-up", media context):
 * a copy up to 5 minutes old is fine and saves a fresh database call per use.
 */
export const getPastMatch = cache(async (id: string) => {
  await connection();
  return source.getMatch(id, { maxAgeSeconds: 300 });
});

export async function getSquad(teamId: string) {
  await connection();
  return source.getSquad(teamId);
}

export async function getTopScorers(competitionId: string) {
  await connection();
  return source.getTopScorers(competitionId);
}

/**
 * League table, live: completed matches plus any match in progress counted at
 * its current score, so the team winning right now climbs the table.
 */
export async function getStandings(competitionId: string) {
  await connection();
  const [rows, live] = await Promise.all([
    source.getStandings(competitionId),
    getMatches({ scope: "live", competitionId }).catch(() => []),
  ]);
  return applyLiveMatches(rows, live);
}

export async function getHeadToHead(
  ...args: Parameters<SportsDataSource["getHeadToHead"]>
) {
  await connection();
  return source.getHeadToHead(...args);
}

/** Which backend is serving data — the UI shows a notice while this is "mock". */
export const DATA_SOURCE_KIND: "mock" | "live" = config.kind === "mock" ? "mock" : "live";

/** Registered teams (current squads); empty for the mock source. */
export async function getRegisteredTeamIds(): Promise<string[]> {
  return config.kind === "supabase" ? registeredTeamIds() : [];
}

export type { PlayerHit };
/** Player name search (public squad data only); empty for the mock source. */
export async function searchPlayers(q: string): Promise<PlayerHit[]> {
  const term = q.trim();
  if (term.length < 2 || config.kind !== "supabase") return [];
  return searchPlayersLive(term.slice(0, 60));
}

/** Public, non-demo matches for the sitemap (real data only). */
export async function getSitemapMatches() {
  await connection();
  return config.kind === "supabase" ? sitemapMatches() : [];
}

/** Public follower count (null when unavailable, e.g. demo data). */
export async function getTeamFollowerCount(teamId: string): Promise<number | null> {
  await connection();
  return config.kind === "supabase" ? teamFollowerCount(teamId).catch(() => null) : null;
}

/** Assists leaderboard (real data only). */
export async function getTopAssists(competitionId: string) {
  await connection();
  return config.kind === "supabase" ? topAssists(competitionId).catch(() => []) : [];
}

/** Goals in finished matches with no named scorer (own goals left out). 0 when it cannot be read. */
export async function getUnnamedGoals(competitionId: string): Promise<number> {
  await connection();
  return config.kind === "supabase" ? unnamedGoals(competitionId).catch(() => 0) : 0;
}

/** The homepage countdown setting from the admin dashboard (see src/lib/featured-match.ts). */
export async function getFeaturedMatchSetting(): Promise<unknown> {
  await connection();
  return config.kind === "supabase" ? featuredMatchSetting().catch(() => undefined) : undefined;
}

export type { PlayerProfileData };

/** Public players (profile pages, sitemap). Empty for the mock source or an older database; throws when the database fails. */
export async function getPlayerIndex() {
  await connection();
  return config.kind === "supabase" ? playerIndex() : [];
}

/**
 * Every public player profile. Throws on a database failure: profile pages
 * and the sitemap must fail visibly (5xx, retried later) rather than report
 * hundreds of players as missing.
 */
export const getPlayerDirectory = cache(async (): Promise<PlayerDirectory> => {
  await connection();
  if (config.kind !== "supabase") return buildDirectory([]);
  const stamp = await directoryStamp();
  if (directory?.stamp !== stamp) {
    const value = playerIndex().then(buildDirectory);
    directory = { stamp, value };
    value.catch(() => {
      if (directory?.value === value) directory = null; // a failure is never kept
    });
  }
  return directory.value;
});

/**
 * The built directory (1,000+ players) is kept in memory and shared by every
 * page that links player names, instead of being parsed and rebuilt per
 * request. The stamp changes at most every 2 minutes, and at once when an
 * admin change clears the public data tag; a new stamp rebuilds the directory.
 */
let directory: { stamp: string; value: Promise<PlayerDirectory> } | null = null;
const directoryStamp = unstable_cache(async () => crypto.randomUUID(), ["player-directory-stamp"], { revalidate: 120, tags: [PUBLIC_DATA_TAG] });

/**
 * Name → profile links for squads, scorers, line-ups and news. Never throws:
 * if players can't be loaded the names simply show without links.
 */
export async function getPlayerLinks(): Promise<PlayerDirectory> {
  try {
    return await getPlayerDirectory();
  } catch (e) {
    console.error("[players] profile links unavailable:", e instanceof Error ? e.message : e);
    return buildDirectory([]);
  }
}

/** One public player's profile; null only when the player isn't public. Throws on a database failure. */
export async function getPlayerProfile(playerId: string): Promise<PlayerProfileData | null> {
  await connection();
  return config.kind === "supabase" ? playerProfile(playerId) : null;
}

/** Jersey (shirt) names for these teams' public players. Never throws: names fall back to full names. */
export async function getJerseyNames(teamIds: string[]): Promise<{ byShirt: Record<string, string>; byPlayer: Record<string, string> }> {
  const empty = { byShirt: {}, byPlayer: {} };
  if (config.kind !== "supabase") return empty;
  try {
    return await jerseyNames(teamIds);
  } catch (e) {
    console.error("[players] jersey names unavailable:", e instanceof Error ? e.message : e);
    return empty;
  }
}
