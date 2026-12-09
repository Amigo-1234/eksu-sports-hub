/**
 * Groups competitions for the Leagues page: the featured VC Cup, what's in
 * season (live, upcoming or recently played), other leagues and cups, and
 * friendlies / one-off match days folded away at the bottom.
 */

export interface CompSummary {
  id: string;
  name: string;
  shortName: string;
  format: "league" | "knockout";
  teams: number;
  matches: number;
  played: number;
  live: number;
  /** Next kick-off (ISO), if any. */
  next: string | null;
  /** Most recent kick-off that has been played (ISO), if any. */
  last: string | null;
}

export interface CompGroups {
  featured: CompSummary | null;
  inSeason: CompSummary[];
  other: CompSummary[];
  friendlies: CompSummary[];
}

const RECENT_MS = 14 * 86_400_000;
const VC = /inter-?faculty|\bvc\s*cup\b/i;
const FRIENDLY = /friendl|novelty|exhibition|charity match/i;

export const isFriendly = (c: Pick<CompSummary, "name" | "shortName" | "matches">) => FRIENDLY.test(`${c.name} ${c.shortName}`) || c.matches <= 1;

export function groupCompetitions(list: CompSummary[], now: number): CompGroups {
  const featured = list.find((c) => VC.test(`${c.name} ${c.shortName}`)) ?? null;
  const rest = list.filter((c) => c !== featured);
  const friendlies = rest.filter(isFriendly);
  const serious = rest.filter((c) => !isFriendly(c));
  const active = (c: CompSummary) => c.live > 0 || c.next != null || (c.last != null && now - Date.parse(c.last) < RECENT_MS);
  const byActivity = (a: CompSummary, b: CompSummary) =>
    b.live - a.live || (a.next && b.next ? Date.parse(a.next) - Date.parse(b.next) : a.next ? -1 : b.next ? 1 : 0) || (Date.parse(b.last ?? "0") || 0) - (Date.parse(a.last ?? "0") || 0);
  const latest = (a: CompSummary, b: CompSummary) => (Date.parse(b.next ?? b.last ?? "0") || 0) - (Date.parse(a.next ?? a.last ?? "0") || 0);
  return {
    featured,
    inSeason: serious.filter(active).sort(byActivity),
    other: serious.filter((c) => !active(c)).sort(latest),
    friendlies: friendlies.sort(latest),
  };
}
