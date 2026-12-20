/**
 * Domain model for EKSU Sports Hub.
 *
 * These types describe what the UI consumes. They are deliberately shaped so a
 * Supabase-backed data source can return the same objects (rows + joins)
 * without the UI changing. All IDs are stable strings.
 */
import type { RegulationsText, SpecialRules } from "./rules/special";

export type ID = string;

/** ISO-8601 timestamp string (UTC), e.g. "2026-09-28T15:00:00.000Z". */
export type ISODateTime = string;

export type SportStatus = "active" | "coming_soon";

export interface Sport {
  id: ID;
  name: string;
  slug: string;
  status: SportStatus;
}

export type CompetitionFormat = "league" | "knockout";

export type CompetitionCategory = "men" | "women" | "mixed";

export interface Competition {
  id: ID;
  sportId: ID;
  name: string;
  /** Short label used in dense lists, e.g. "Inter-Faculty". */
  shortName: string;
  season: string;
  format: CompetitionFormat;
  /** Set only for short formats: length of each half in seconds (e.g. 450 = 7:30). */
  halfSeconds?: number;
  /** Special competition rules (absent: normal football). */
  specialRules?: SpecialRules | null;
  /** Public Rules & Regulations text (special-rules competitions only). */
  regulations?: RegulationsText | null;
  category: CompetitionCategory;
  description: string;
  /** Team IDs participating in the competition. */
  teamIds: ID[];
  /** A group stage: one table per group (format is "league" for tables). */
  hasGroups?: boolean;
}

export type TeamKind = "faculty" | "department" | "club";

export interface Team {
  id: ID;
  name: string;
  /** Medium-length label for lists, e.g. "Engineering". */
  shortName: string;
  /** 2–4 letter code used on crests and in narrow tables. */
  code: string;
  kind: TeamKind;
  category: CompetitionCategory;
  /** Crest colours. Hex strings. `primary` is the crest fill. */
  colors: { primary: string; secondary: string };
  /** URL-friendly name, e.g. "internationalist-fc" (public team page address). */
  slug?: string;
  /** False for retired/test teams: kept for history, hidden from search engines. */
  active?: boolean;
  /** Crest uploaded from the admin dashboard (public image URL). */
  crest?: string;
}

/**
 * Public-facing match status. The backend is expected to run a simpler clock
 * state machine (see `MatchPhase` in `status.ts`); `toMatchStatus()` maps it.
 */
export type MatchStatus =
  | "SCHEDULED"
  | "LIVE_FIRST_HALF"
  | "HALF_TIME"
  | "LIVE_SECOND_HALF"
  | "FULL_TIME"
  | "POSTPONED"
  | "CANCELLED"
  | "ABANDONED";

export interface Score {
  home: number;
  away: number;
}

export interface Venue {
  id: ID;
  name: string;
  shortName: string;
}

export interface Match {
  id: ID;
  competitionId: ID;
  homeTeamId: ID;
  awayTeamId: ID;
  venueId: ID;
  /** Scheduled kick-off. */
  kickoffAt: ISODateTime;
  status: MatchStatus;
  /** Null until the match has kicked off. */
  score: Score | null;
  /** Human round label, e.g. "Matchday 5" or "Semi-final". */
  round: string;
  /**
   * Wall-clock time the current period started (first or second half).
   * Used to derive the running minute on live matches. Null otherwise.
   */
  periodStartedAt: ISODateTime | null;
  /** Explanation for postponed / cancelled / abandoned matches. */
  statusNote?: string;
  /** Minute play stopped, for abandoned matches. */
  abandonedMinute?: number;
  /** Server change counter (real data only) — realtime clients compare against it. */
  seq?: number;
  /**
   * Authoritative clock fields (real data only). When present the minute is
   * derived from these (pauses, offsets) rather than from `periodStartedAt`.
   */
  clock?: PublicClock | null;
}

/** The server's clock state for the current period (all times ISO). */
export interface PublicClock {
  period: number | null;
  periodStartedAt: ISODateTime | null;
  periodEndedAt: ISODateTime | null;
  periodOffsetSeconds: number;
  clockRunning: boolean;
  pausedAt: ISODateTime | null;
  accumulatedPauseSeconds: number;
  stoppageSeconds: number;
  /** Half lengths of this match in seconds (45:00 / 15:00 unless the competition sets a short format). */
  halfSeconds?: number;
  etHalfSeconds?: number;
  /** Special rules this match is played under (absent: normal football). */
  rules?: SpecialRules;
  /** Active playing time of the periods already ended (suspension countdowns). */
  activeBaseSeconds?: number;
}

export type MatchEventType =
  | "GOAL"
  | "OWN_GOAL"
  | "PENALTY_GOAL"
  | "PENALTY_MISS"
  /** Referee awards a penalty: never changes the score. */
  | "PENALTY_AWARDED"
  /** Penalty saved by the goalkeeper: never changes the score. */
  | "PENALTY_SAVED"
  | "YELLOW_CARD"
  /** Second booking: the player is sent off. */
  | "SECOND_YELLOW"
  | "RED_CARD"
  | "SUBSTITUTION"
  /** Play stopped for an injury (no medical details). */
  | "INJURY"
  /** Special rules only: return after a temporary red-card suspension. */
  | "SUSPENSION_RETURN"
  /** Special rules only: permanent exclusion. */
  | "EXCLUSION";

/**
 * Player reference. Demo data only carries shirt numbers — no names — so we
 * never invent identities for real students.
 */
export interface PlayerRef {
  /** Null when the operator recorded the event without a player. */
  shirtNumber: number | null;
  name?: string;
}

export interface MatchEvent {
  id: ID;
  matchId: ID;
  type: MatchEventType;
  /** Team of the player involved (for OWN_GOAL, the player's own team). */
  teamId: ID;
  minute: number;
  /** Stoppage-time minutes, e.g. 45+2 → minute 45, addedTime 2. */
  addedTime?: number;
  player: PlayerRef;
  /** SUBSTITUTION: player coming on. `player` is the one going off. */
  playerIn?: PlayerRef;
  /** GOAL: the assisting player, when named. */
  assist?: PlayerRef;
  /** Server order (real data only). */
  seq?: number;
  /** 1–2 when known (real data): which half the event belongs to. */
  period?: number;
}

export interface FormResult {
  matchId: ID;
  outcome: "W" | "D" | "L";
}

export interface Standing {
  competitionId: ID;
  teamId: ID;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Most recent last. */
  form: FormResult[];
  /** Group-stage competitions: the team's group, e.g. "Group A". Positions are within the group. */
  group?: string;
}

/* ------------------------------------------------------------------------ */
/* View models: joined shapes returned by the data layer.                    */
/* ------------------------------------------------------------------------ */

export interface MatchSummary extends Match {
  homeTeam: Team;
  awayTeam: Team;
  competition: Competition;
  venue: Venue;
}

export interface MatchDetail extends MatchSummary {
  /** Chronological. Empty array when no events are recorded. */
  events: MatchEvent[];
  /**
   * Confirmed (published) line-ups, home first. Undefined when the data
   * source does not provide line-ups (demo data); empty when none are
   * published yet.
   */
  lineups?: PublicLineup[];
  /**
   * DEMO SHOWCASE match (real data only): demonstration data for presenting
   * the platform. Never an official result; always labelled as such.
   */
  isDemo?: boolean;
  /** Match statistics. Only DEMO SHOWCASE matches carry (demonstration) stats. */
  stats?: MatchStats | null;
  /** Match officials entered by the organisers (referee, assistants…). */
  officials?: MatchOfficial[];
  /** When the final whistle was recorded (real data only). */
  finishedAt?: string | null;
}

export interface MatchOfficial {
  role: "REFEREE" | "ASSISTANT_1" | "ASSISTANT_2" | "FOURTH" | "COMMISSIONER";
  name: string;
}

/** One team's statistics. null = not recorded for this match (shown as unavailable, never 0). */
export interface TeamMatchStats {
  possession: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  shotsOffTarget: number | null;
  shotsBlocked: number | null;
  corners: number | null;
  fouls: number | null;
  offsides: number | null;
  saves: number | null;
  yellowCards: number | null;
  redCards: number | null;
}

export interface MatchStats {
  /** True for demonstration statistics (not officially collected). */
  demo: boolean;
  note: string;
  home: TeamMatchStats;
  away: TeamMatchStats;
}

/** A published team sheet. Public-safe: display name, shirt, position only. */
export interface PublicLineup {
  teamId: ID;
  formation: string | null;
  /** DEMO SHOWCASE team sheet (demonstration only, not an official line-up). */
  demo?: boolean;
  /** Not official: copied from the team's last confirmed line-up (match date in `predictedFrom`). */
  predicted?: boolean;
  predictedFrom?: string;
  players: PublicLineupPlayer[];
}

export interface PublicLineupPlayer {
  shirtNumber: number;
  name: string | null;
  /** Name on the shirt (pitch label); `name` stays the full name. */
  jerseyName?: string | null;
  role: "STARTER" | "SUBSTITUTE";
  position: string | null;
  /** Normalised pitch coordinates (0–100, attacking upwards); starters only. */
  x: number | null;
  y: number | null;
  captain: boolean;
  goalkeeper: boolean;
  /** Derived by the server from the line-up + non-voided events. */
  onField: boolean;
  subbedOn: boolean;
  subbedOff: boolean;
  onMinute: number | null;
  onExtra: number | null;
  offMinute: number | null;
  offExtra: number | null;
  sentOff: boolean;
  /** Special rules: serving a temporary suspension (ends at this active-play second). */
  suspended?: boolean;
  suspensionEndsActive?: number | null;
  excluded?: boolean;
  /** Times this player came on / went off (rolling substitutions). */
  entries?: number;
  exits?: number;
  redCards?: number;
  booked: boolean;
  goals: number;
}

/** Competition top scorers row. Players with equal goals share a rank. */
/** A player on a team's public squad list (active, screening-cleared, current season). */
export interface SquadPlayer {
  name: string;
  shirtNumber: number;
  /** GK, DF, MF, FW or null. */
  position: string | null;
  captain: boolean;
}

export interface TopScorer {
  rank: number;
  playerName: string | null;
  teamId: ID;
  teamName: string;
  teamShortName: string;
  goals: number;
}

export interface StandingRow extends Standing {
  team: Team;
  /** Set on the live table for a team playing now: its match counted at the current score. */
  live?: { matchId: ID; outcome: FormResult["outcome"]; goalsFor: number; goalsAgainst: number };
  /** Live table only: places gained (positive) or lost (negative) against the full-time table. */
  movement?: number;
}
