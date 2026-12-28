import type {
  Competition,
  ID,
  MatchDetail,
  MatchSummary,
  Sport,
  SquadPlayer,
  StandingRow, TopScorer,
  Team,
} from "../types";

/**
 * - live:     in play or at half-time, kick-off ascending
 * - upcoming: not yet played (scheduled, or disrupted from today onward), kick-off ascending
 * - results:  finished, or disrupted before today, most recent first
 * - all:      everything, kick-off ascending
 */
export type MatchScope = "live" | "upcoming" | "results" | "all";

export interface MatchQuery {
  scope?: MatchScope;
  competitionId?: ID;
  teamId?: ID;
  /** Campus calendar date, "YYYY-MM-DD". */
  date?: string;
  limit?: number;
  /** Only these matches (favourites). */
  ids?: ID[];
}

/** One page of a match list, with the total so pages can be numbered. */
export interface MatchPage {
  items: MatchSummary[];
  total: number;
}

/** The little a filter bar needs to know about a match. */
export interface MatchStub {
  kickoffAt: string;
  competitionId: ID;
}

/**
 * Everything the public frontend reads. The mock implementation lives in
 * `./mock`; a Supabase implementation only needs to satisfy this interface.
 */
export interface SportsDataSource {
  /** Reference "now" (ms) used to decide today / upcoming / live. */
  now(): number;
  getSports(): Promise<Sport[]>;
  getCompetitions(): Promise<Competition[]>;
  getCompetition(id: ID): Promise<Competition | null>;
  getTeams(): Promise<Team[]>;
  getTeam(id: ID): Promise<Team | null>;
  getMatches(query?: MatchQuery): Promise<MatchSummary[]>;
  /** Page `page` (from 1) of a list: only these rows are read from the database. */
  getMatchPage(query: MatchQuery, page: number, size: number): Promise<MatchPage>;
  /**
   * Dates and competitions of the nearest matches in a scope (at most 1,000),
   * for the matchday strip and competition filters.
   */
  getMatchIndex(scope: "upcoming" | "results"): Promise<MatchStub[]>;
  /**
   * One match with events, line-ups and stats. Fresh by default (it can be live);
   * `maxAgeSeconds` allows a cached copy for finished matches read as history.
   */
  getMatch(id: ID, options?: { maxAgeSeconds?: number }): Promise<MatchDetail | null>;
  /** Empty for knockout competitions. */
  getStandings(competitionId: ID): Promise<StandingRow[]>;
  /** Public squad list: active, screening-cleared players of the current season. Empty when none. */
  getSquad(teamId: ID): Promise<SquadPlayer[]>;
  /** Goals + penalties by named players (own goals excluded); ties share a rank. */
  getTopScorers(competitionId: ID): Promise<TopScorer[]>;
  /** Completed meetings between two teams, most recent first. */
  getHeadToHead(
    teamA: ID,
    teamB: ID,
    options?: { excludeMatchId?: ID; limit?: number },
  ): Promise<MatchSummary[]>;
}
