/**
 * Goals waiting for a scorer, grouped by match. Pure, tested (tests/scorers.test.ts).
 * Nothing here guesses a scorer: the administrator picks each one from the
 * confirmed line-up, or from the squad when no line-up was confirmed.
 */
import { isPlaceholderName } from "../graphics/records.ts";
import { readNote } from "../match-note.ts";

export interface SquadPlayer {
  id: string;
  shirt: number;
  name: string;
}
export interface OpenGoal {
  id: string;
  side: "home" | "away";
  minute: string;
  kind: "GOAL" | "PENALTY_GOAL" | "OWN_GOAL";
  /** The stand-in player it is credited to now, if any. */
  standIn: string | null;
}
export interface OpenMatch {
  id: string;
  at: string;
  competition: string;
  home: { id: string; name: string };
  away: { id: string; name: string };
  score: { home: number; away: number };
  /** The match note says the scorers were not reported. */
  unknown: boolean;
  goals: OpenGoal[];
  players: { home: SquadPlayer[]; away: SquadPlayer[] };
}

export interface RawGoal {
  id: string;
  match_id: string;
  team_id: string;
  type: OpenGoal["kind"];
  minute: number;
  minute_extra: number | null;
  name: string | null;
}
export interface RawMatch {
  id: string;
  at: string;
  note: string | null;
  competition: string;
  home: { id: string; name: string };
  away: { id: string; name: string };
  score: { home: number; away: number };
}
type RawPlayer = { player_id: string; shirt_number: number; name: string | null; placeholder: boolean };

/** Real people only, by shirt number. */
export const realPlayers = (rows: RawPlayer[]): SquadPlayer[] =>
  rows
    .filter((p) => p.name?.trim() && !p.placeholder && !isPlaceholderName(p.name))
    .map((p) => ({ id: p.player_id, shirt: p.shirt_number, name: p.name!.trim() }))
    .sort((a, b) => a.shirt - b.shirt);

export function openMatches(goals: RawGoal[], matches: RawMatch[], sheet: (match: string, team: string) => RawPlayer[] | undefined, squad: (match: string, team: string) => RawPlayer[] | undefined): OpenMatch[] {
  const unique = [...new Map(goals.map((g) => [g.id, g])).values()];
  return matches
    .flatMap((m) => {
      const own = unique
        .filter((g) => g.match_id === m.id)
        .sort((a, b) => a.minute - b.minute || (a.minute_extra ?? 0) - (b.minute_extra ?? 0))
        // The team is the one the player plays for: an own goal counts for the other side.
        .map((g): OpenGoal => ({ id: g.id, side: g.team_id === m.home.id ? "home" : "away", minute: g.minute_extra ? `${g.minute}+${g.minute_extra}'` : `${g.minute}'`, kind: g.type, standIn: g.name }));
      if (!own.length) return [];
      const of = (team: string) => realPlayers(sheet(m.id, team) ?? squad(m.id, team) ?? []);
      return [{ id: m.id, at: m.at, competition: m.competition, home: m.home, away: m.away, score: m.score, unknown: readNote(m.note).scorersUnknown, goals: own, players: { home: of(m.home.id), away: of(m.away.id) } }];
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
