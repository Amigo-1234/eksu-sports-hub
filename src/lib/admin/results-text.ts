/**
 * Reads scores from a pasted message ("Darul Sunah 2-1 Shonibare") and fits them
 * to fixtures that are waiting for a result. Pure, tested (tests/results-text.test.ts).
 * It only fills the form: the administrator checks and saves every result.
 */
import { matchName } from "../name-match.ts";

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
}
export interface ReadResults {
  /** Scores by match id, in the fixture's own home/away order. */
  scores: Record<string, { home: number; away: number }>;
  /** Lines with a score that were not used, and why. */
  unread: { line: string; why: string }[];
}

const LINE = /^(.+?)\s*(\d{1,2})\s*[-–—:]\s*(\d{1,2})\s*(\D.*)$/;
const clean = (s: string) => s.replace(/[*_~]/g, "").replace(/\p{Extended_Pictographic}|[\u200d\ufe0f]/gu, "").replace(/^\s*(?:\d{1,2}[.)]|[-•–])\s+/, "").replace(/\s+/g, " ").trim();

export function readResults(text: string, pending: PendingResult[]): ReadResults {
  const teams = [...new Map(pending.flatMap((m) => [m.home, m.away]).map((t) => [t.id, t])).values()];
  const out: ReadResults = { scores: {}, unread: [] };
  const seen = new Map<string, string>();
  for (const raw of text.slice(0, RESULTS_TEXT_MAX).split(/\r?\n/)) {
    const line = clean(raw);
    const m = LINE.exec(line);
    if (!m) continue;
    const no = (why: string) => out.unread.push({ line, why });
    const a = matchName(m[1].replace(/^(?:ft|full[ -]?time|result)\s*[:-]?\s*/i, ""), teams).id;
    const b = matchName(m[4].replace(/\s*[([].*$/, "").replace(/\s+(?:ft|full[ -]?time)\.?$/i, ""), teams).id;
    if (!a || !b || a === b) {
      no("No waiting fixture has these teams.");
      continue;
    }
    const found = pending.filter((x) => (x.home.id === a && x.away.id === b) || (x.home.id === b && x.away.id === a));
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
