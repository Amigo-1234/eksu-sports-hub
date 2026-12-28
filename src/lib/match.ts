import { formatKickoff } from "./format";
import { isDisrupted, isLive, showsScore, statusLongLabel } from "./status";
import type { Competition, ID, MatchSummary, Team } from "./types";

export type Side = "home" | "away";

/** Winner of a completed match; null if not finished. */
export function matchWinner(m: Pick<MatchSummary, "status" | "score">): Side | "draw" | null {
  if (m.status !== "FULL_TIME" || !m.score) return null;
  if (m.score.home > m.score.away) return "home";
  if (m.score.home < m.score.away) return "away";
  return "draw";
}

/** Outcome from one team's point of view. */
export function outcomeFor(m: MatchSummary, teamId: ID): "W" | "D" | "L" | null {
  const w = matchWinner(m);
  if (!w) return null;
  if (w === "draw") return "D";
  const side: Side = m.homeTeamId === teamId ? "home" : "away";
  return w === side ? "W" : "L";
}

/** The one match a team's card shows: live, else the next fixture, else the latest result. */
export function teamCardMatch(matches: MatchSummary[], teamId: ID): MatchSummary | undefined {
  let live: MatchSummary | undefined, next: MatchSummary | undefined, last: MatchSummary | undefined;
  for (const m of matches) {
    if (m.homeTeamId !== teamId && m.awayTeamId !== teamId) continue;
    if (isLive(m.status)) live ??= m;
    else if (m.status === "SCHEDULED") {
      if (!next || m.kickoffAt < next.kickoffAt) next = m;
    } else if (m.score && (!last || m.kickoffAt > last.kickoffAt)) last = m;
  }
  return live ?? next ?? last;
}

/* One small copy per team and competition, so a page that repeats them sends each only once. */
const slimComps = new WeakMap<Competition, Competition>();
const slimTeams = new WeakMap<Team, Team>();

function once<T extends object>(store: WeakMap<T, T>, full: T, make: () => T): T {
  let v = store.get(full);
  if (!v) store.set(full, (v = make()));
  return v;
}

export const slimTeam = (t: Team): Team => once(slimTeams, t, () => ({ ...t }));

/**
 * The match as lists need it, for sending to the browser: without the
 * competition's full team list, description and rules (several KB each time).
 */
export function slimMatch(m: MatchSummary): MatchSummary {
  const competition = once(slimComps, m.competition, () => {
    const { id, sportId, name, shortName, season, format, category } = m.competition;
    return { id, sportId, name, shortName, season, format, category, description: "", teamIds: [] };
  });
  return { ...m, homeTeam: slimTeam(m.homeTeam), awayTeam: slimTeam(m.awayTeam), competition };
}

export function matchHref(id: ID) {
  return `/matches/${encodeURIComponent(id)}`;
}

/** Full sentence describing a match for assistive tech. */
export function matchAccessibleLabel(m: MatchSummary, now: number): string {
  const teams = `${m.homeTeam.name} versus ${m.awayTeam.name}`;
  const score =
    showsScore(m.status) && m.score ? `, ${m.score.home}–${m.score.away}` : "";
  let state: string;
  if (isLive(m.status)) state = `Live, ${statusLongLabel(m.status).toLowerCase()}`;
  else if (m.status === "FULL_TIME") state = "Full-time";
  else if (isDisrupted(m.status)) state = statusLongLabel(m.status);
  else state = `Kick-off ${formatKickoff(m.kickoffAt, now)}`;
  return `${teams}${score}. ${state}. ${m.competition.shortName}.`;
}
