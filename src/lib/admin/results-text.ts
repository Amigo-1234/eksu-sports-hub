/**
 * Reads scores from a pasted message ("Darul Sunah 2-1 Shonibare") and fits them
 * to fixtures that are waiting for a result. Pure, tested (tests/results-text.test.ts).
 * It only fills the form: the administrator checks and saves every result.
 */
import { matchName, norm } from "../name-match.ts";
import { formatWatDateTime } from "./time.ts";

export const RESULTS_TEXT_MAX = 6000;

export interface PendingTeam {
  id: string;
  name: string;
  short_name: string;
  code: string;
}
export interface PendingResult {
  id: string;
  at: string;
  competition: string;
  round: string | null;
  home: PendingTeam;
  away: PendingTeam;
  /** These teams finished a later match in the same competition: this fixture was probably moved to that date. */
  played?: { at: string; home: string; away: string; score: string } | null;
}

export interface FinishedMatch {
  competition: string;
  at: string;
  home: { id: string; short_name: string };
  away: { id: string; short_name: string };
  score: string;
}
/** The later result between the same teams in the same competition, if there is one. */
export function laterResult(f: { competition: string; at: string; home: string; away: string }, finished: FinishedMatch[]): PendingResult["played"] {
  const x = finished.find((m) => m.competition === f.competition && Date.parse(m.at) > Date.parse(f.at) && ((m.home.id === f.home && m.away.id === f.away) || (m.home.id === f.away && m.away.id === f.home)));
  return x ? { at: x.at, home: x.home.short_name, away: x.away.short_name, score: x.score } : null;
}
export interface ReadResults {
  /** Scores by match id, in the fixture's own home/away order. */
  scores: Record<string, { home: number; away: number }>;
  /** Lines with a score that were not used, and why. */
  unread: { line: string; why: string }[];
}

const LINE = /^(.+?)\s*(\d{1,2})\s*[-–—:]\s*(\d{1,2})\s*(\D.*)$/;
/** A line that is only a date, such as "Sat 26 Dec": it applies to the scores under it. */
const DAY = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s+\d{4})?\s*:?$/i;
const dayOf = (iso: string) => formatWatDateTime(iso).split(" ").slice(1, 3).join(" ").toLowerCase();
const NO_SCORE = /\b(?:not played|postponed|abandoned|cancell?ed|walk ?over|w\/o)\b/i;
const clean = (s: string) => s.replace(/[*_~?]/g, "").replace(/\p{Extended_Pictographic}|[\u200d\ufe0f]/gu, "").replace(/^\s*(?:\d{1,2}[.)]|[-•–])\s+/, "").replace(/\s+/g, " ").trim();

export function readResults(text: string, pending: PendingResult[]): ReadResults {
  const teams = [...new Map(pending.flatMap((m) => [m.home, m.away]).map((t) => [t.id, t])).values()];
  const out: ReadResults = { scores: {}, unread: [] };
  const seen = new Map<string, string>();
  let day = "";
  for (const raw of text.slice(0, RESULTS_TEXT_MAX).split(/\r?\n/)) {
    const line = clean(raw);
    const no = (why: string) => out.unread.push({ line, why });
    const d = DAY.exec(line);
    if (d) {
      day = `${Number(d[1])} ${d[2].toLowerCase()}`;
      continue;
    }
    if (NO_SCORE.test(line)) {
      const text = ` ${norm(line)} `;
      if (teams.some((t) => text.includes(` ${norm(t.name)} `) || text.includes(` ${norm(t.short_name)} `))) no("Not an ordinary score. Use “Walkover” or “Not played?” on the match below.");
      continue;
    }
    const m = LINE.exec(line);
    if (!m) continue;
    const a = matchName(m[1].replace(/^(?:ft|full[ -]?time|result)\s*[:-]?\s*/i, ""), teams).id;
    const b = matchName(m[4].replace(/\s*[([].*$/, "").replace(/\s+(?:ft|full[ -]?time)\.?$/i, ""), teams).id;
    if (!a || !b || a === b) {
      no("No waiting fixture has these teams.");
      continue;
    }
    const pair = pending.filter((x) => (x.home.id === a && x.away.id === b) || (x.home.id === b && x.away.id === a));
    if (pair.length && pair.every((x) => x.played)) {
      no("These teams already have a later result in this competition. Check below that this is a different match.");
      continue;
    }
    const found = pair.filter((x) => !x.played && (!day || dayOf(x.at) === day));
    if (pair.length && !found.length) {
      no("These teams have a fixture waiting, but on another date. Check it below.");
      continue;
    }
    if (found.length !== 1) {
      no(found.length ? "These teams have more than one fixture waiting. Enter it below." : "These teams have no fixture waiting for a result.");
      continue;
    }
    const f = found[0];
    const [x, y] = [Number(m[2]), Number(m[3])];
    const score = f.home.id === a ? { home: x, away: y } : { home: y, away: x };
    const key = `${score.home}-${score.away}`;
    if (seen.has(f.id) && seen.get(f.id) !== key) {
      delete out.scores[f.id];
      no("The message gives two different scores for this match.");
      continue;
    }
    seen.set(f.id, key);
    out.scores[f.id] = score;
  }
  return out;
}
