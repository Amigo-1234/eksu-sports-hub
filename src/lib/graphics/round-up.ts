/**
 * Round-up graphics: results or fixtures of several matches. Periods, choice of
 * matches and pages. Pure, tested (tests/round-up.test.ts). Scores are copied
 * from the official record; a match without a result is counted, never guessed.
 */
import type { GraphicTeam, SizeId } from "./match-graphic.ts";

export const PERIODS = {
  "last-weekend": { label: "Last weekend", kind: "results" },
  "last-7": { label: "Last 7 days", kind: "results" },
  "next-weekend": { label: "Next weekend", kind: "fixtures" },
  "next-7": { label: "Next 7 days", kind: "fixtures" },
} as const;
export type PeriodId = keyof typeof PERIODS;

const DAY = 864e5;
/** Campus time is one hour ahead of UTC all year. */
const WAT = 3600_000;
const key = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * First and last campus day of a period. A weekend is Friday to Sunday. "Last
 * weekend" is the current one from Saturday on; "next weekend" is the coming
 * one, or what is left of the current one.
 */
export function periodDays(id: PeriodId, now: number): { from: string; to: string } {
  const today = Date.parse(`${key(now + WAT)}T00:00:00Z`);
  const wd = new Date(today).getUTCDay(); // 0 Sunday … 5 Friday, 6 Saturday
  if (id === "last-7") return { from: key(today - 6 * DAY), to: key(today) };
  if (id === "next-7") return { from: key(today), to: key(today + 6 * DAY) };
  if (id === "last-weekend") {
    const friday = today - (((wd + 7 - 5) % 7) + (wd === 5 ? 7 : 0)) * DAY;
    return { from: key(friday), to: key(friday + 2 * DAY) };
  }
  const inside = wd === 5 || wd === 6 || wd === 0;
  const friday = inside ? today - ((wd + 7 - 5) % 7) * DAY : today + ((5 - wd + 7) % 7) * DAY;
  return { from: inside ? key(today) : key(friday), to: key(friday + 2 * DAY) };
}

const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "25–27 December 2026", or "30 December 2026 – 5 January 2027". */
export function rangeText(from: string, to: string): string {
  const [a, b] = [from, to].map((k) => ({ d: Number(k.slice(8)), m: LONG[Number(k.slice(5, 7)) - 1], y: k.slice(0, 4) }));
  if (from === to) return `${a.d} ${a.m} ${a.y}`;
  if (a.m === b.m && a.y === b.y) return `${a.d}–${b.d} ${b.m} ${b.y}`;
  return `${a.d} ${a.m}${a.y === b.y ? "" : ` ${a.y}`} – ${b.d} ${b.m} ${b.y}`;
}

export interface RoundUpMatch {
  id: string;
  at: string;
  /** "Sat 26 Dec" and "4:30 PM". */
  day: string;
  time: string;
  competitionId: string;
  competition: string;
  round: string;
  home: GraphicTeam;
  away: GraphicTeam;
  /** Full time only. */
  score: { home: number; away: number } | null;
  walkover: boolean;
}
export interface RoundUp {
  period: PeriodId;
  range: string;
  matches: RoundUpMatch[];
  /** Matches in the period that should be over but have no result. */
  missing: { id: string; competitionId: string }[];
  asOf: string;
}

export const PER_PICTURE: Record<SizeId, number> = { portrait: 7, square: 5, story: 10 };

/** By competition, then kick-off, so each competition reads as one block. */
export function orderMatches(list: RoundUpMatch[]): RoundUpMatch[] {
  const first = new Map<string, string>();
  for (const m of [...list].sort((a, b) => a.at.localeCompare(b.at))) if (!first.has(m.competitionId)) first.set(m.competitionId, m.at);
  return [...list].sort((a, b) => first.get(a.competitionId)!.localeCompare(first.get(b.competitionId)!) || a.competitionId.localeCompare(b.competitionId) || a.at.localeCompare(b.at) || a.home.name.localeCompare(b.home.name));
}
/** Even pages: 8 matches at 7 a picture make 4 and 4, not 7 and 1. */
export function picturesOf<T>(list: T[], per: number): T[][] {
  const pages = Math.max(1, Math.ceil(list.length / per));
  const base = Math.floor(list.length / pages);
  const extra = list.length % pages;
  let at = 0;
  return Array.from({ length: pages }, (_, i) => list.slice(at, (at += base + (i < extra ? 1 : 0))));
}
