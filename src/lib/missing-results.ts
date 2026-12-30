/**
 * Says how complete a table or scorers list is. Pure, tested
 * (tests/missing-results.test.ts). A match counts as missing when its kick-off
 * is long past and no result was entered; nothing is assumed about its score.
 */
import { isNoResult } from "./status.ts";
import type { MatchStatus } from "./types.ts";

type Row = { teamId: string; group?: string };
type Listed = { homeTeamId: string; awayTeamId: string; round: string; status: MatchStatus; kickoffAt: string };

/** Knockout matches never count in a table, even between two teams of one group. */
const KNOCKOUT = /\b(?:semi|quarter|final|knock-?out|play-?offs?|round of \d+|last \d+|third[- ]place|3rd[- ]place)/i;

/** The same two teams finished a match later on: the overdue fixture was moved, not forgotten. */
const moved = (m: Listed, all: Listed[]) =>
  all.some((x) => x.status === "FULL_TIME" && x.kickoffAt > m.kickoffAt && [x.homeTeamId, x.awayTeamId].includes(m.homeTeamId) && [x.homeTeamId, x.awayTeamId].includes(m.awayTeamId));

/** Matches of this table that should have a result by now and do not. */
export function missingFromTable(rows: Row[], matches: Listed[], now: number): number {
  const group = new Map(rows.map((r) => [r.teamId, r.group]));
  return matches.filter(
    (m) => isNoResult(m, now) && !KNOCKOUT.test(m.round) && group.has(m.homeTeamId) && group.has(m.awayTeamId) && group.get(m.homeTeamId) === group.get(m.awayTeamId) && !moved(m, matches),
  ).length;
}

export const missingResults = (matches: Listed[], now: number): number => matches.filter((m) => isNoResult(m, now) && !moved(m, matches)).length;

export function tableNote(missing: number): string | null {
  if (!missing) return null;
  return missing === 1 ? "1 match was due but has no result yet, so this table may change." : `${missing} matches were due but have no result yet, so this table may change.`;
}

export function scorersNote(missing: number, unnamed: number): string | null {
  const parts = [
    unnamed ? `${unnamed} recorded goal${unnamed === 1 ? " has" : "s have"} no named scorer yet` : "",
    missing ? `${missing} match${missing === 1 ? "" : "es"} that ${missing === 1 ? "was" : "were"} due ${missing === 1 ? "has" : "have"} no result yet` : "",
  ].filter(Boolean);
  return parts.length ? `${parts.join(", and ")}, so this list may change.` : null;
}
