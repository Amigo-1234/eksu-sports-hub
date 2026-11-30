/**
 * A team's public record, computed only from finished matches on record
 * (full-time results). Pure and dependency-free so it can be unit-tested:
 * nothing here is estimated or invented.
 */
import type { ID } from "./types.ts";

/** The fields of a match this needs (a MatchSummary satisfies it). */
export interface RecordMatch {
  id: ID;
  status: string;
  kickoffAt: string;
  homeTeamId: ID;
  awayTeamId: ID;
  score: { home: number; away: number } | null;
  round: string;
  competitionId: ID;
  competition: { name: string };
}

export interface Honour {
  competitionId: ID;
  competitionName: string;
  matchId: ID;
}

export interface TeamRecord {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Most recent result first. */
  form: ("W" | "D" | "L")[];
  /** Current run, from the latest match backwards (null with no matches). */
  streak: { kind: "won" | "unbeaten" | "drew" | "lost" | "winless"; count: number } | null;
  /** Finals won outright at full time (a final level at full time is not counted). */
  honours: Honour[];
}

const isFinal = (round: string) => /^\s*(grand\s+)?final\s*$/i.test(round);

export function teamRecord(teamId: ID, matches: RecordMatch[]): TeamRecord {
  const done = matches
    .filter((m) => m.status === "FULL_TIME" && m.score && (m.homeTeamId === teamId || m.awayTeamId === teamId))
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt));

  const r: TeamRecord = { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, form: [], streak: null, honours: [] };
  for (const m of done) {
    const home = m.homeTeamId === teamId;
    const gf = home ? m.score!.home : m.score!.away;
    const ga = home ? m.score!.away : m.score!.home;
    const o = gf > ga ? "W" : gf < ga ? "L" : "D";
    r.played++;
    r.goalsFor += gf;
    r.goalsAgainst += ga;
    if (o === "W") r.won++;
    else if (o === "D") r.drawn++;
    else r.lost++;
    r.form.push(o);
    if (o === "W" && isFinal(m.round)) r.honours.push({ competitionId: m.competitionId, competitionName: m.competition.name, matchId: m.id });
  }

  if (r.form.length > 0) {
    const run = (ok: (o: string) => boolean) => {
      let n = 0;
      while (n < r.form.length && ok(r.form[n])) n++;
      return n;
    };
    const wins = run((o) => o === "W");
    const unbeaten = run((o) => o !== "L");
    const losses = run((o) => o === "L");
    const winless = run((o) => o !== "W");
    if (wins >= 2) r.streak = { kind: "won", count: wins };
    else if (unbeaten >= 3) r.streak = { kind: "unbeaten", count: unbeaten };
    else if (losses >= 2) r.streak = { kind: "lost", count: losses };
    else if (winless >= 3) r.streak = { kind: "winless", count: winless };
    else if (r.form[0] === "D" && run((o) => o === "D") >= 2) r.streak = { kind: "drew", count: run((o) => o === "D") };
  }
  return r;
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const num = (n: number) => WORDS[n] ?? String(n);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Plain-English summary of the record, e.g. "Internationalist FC have won their
 * last five recorded matches." Only states what the record shows.
 */
export function recordSentences(teamName: string, r: TeamRecord): string[] {
  if (r.played === 0) return [];
  const out = [
    `${teamName} have played ${plural(r.played, "recorded match", "recorded matches")} on EKSU Sports Hub: ${plural(r.won, "win")}, ${plural(r.drawn, "draw")} and ${plural(r.lost, "defeat")}, scoring ${r.goalsFor} and conceding ${r.goalsAgainst}.`,
  ];
  const s = r.streak;
  if (s) {
    const last = s.count < r.played ? `their last ${num(s.count)} recorded matches` : s.count === 2 ? "both of their recorded matches" : `all ${num(s.count)} of their recorded matches`;
    const verb = { won: "have won", unbeaten: "are unbeaten in", drew: "have drawn", lost: "have lost", winless: "are without a win in" }[s.kind];
    out.push(`${teamName} ${verb} ${last}.`);
  }
  for (const h of r.honours) out.push(`${teamName} won the final of ${h.competitionName}.`);
  return out;
}
