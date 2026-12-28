import { dateKey } from "./format.ts";
import { isLive } from "./status.ts";
import type { MatchSummary } from "./types";

/** Home page cards: matches in play, then the next few, then the latest results. Never the same match twice. */
export function spotlightMatches(live: MatchSummary[], upcoming: MatchSummary[], results: MatchSummary[], skipId?: string): MatchSummary[] {
  const free = (m: MatchSummary) => m.id !== skipId;
  return [
    ...live.filter(free).slice(0, 4),
    ...upcoming.filter((m) => m.status === "SCHEDULED" && free(m)).slice(0, live.length > 0 ? 2 : 3),
    ...results.filter((m) => m.status === "FULL_TIME" && m.score && free(m)).slice(0, 2),
  ];
}

/** Everything on today's list: matches in play first (also one that began before midnight), then kick-off order. */
export function todaysGames(live: MatchSummary[], today: MatchSummary[]): MatchSummary[] {
  return [...live, ...today.filter((m) => !isLive(m.status))];
}

/** "Starts in 3 days", "Tomorrow", "Starts in 2 h 15 min": from the page's own time, so it needs no timer. */
export function startsIn(kickoffAt: string, now: number): string {
  const ms = Date.parse(kickoffAt) - now;
  if (ms <= 60_000) return "Kick-off time";
  const days = Math.round((Date.parse(`${dateKey(kickoffAt)}T00:00:00Z`) - Date.parse(`${dateKey(now)}T00:00:00Z`)) / 86_400_000);
  if (days > 1) return `Starts in ${days} days`;
  if (days === 1 && ms > 12 * 3_600_000) return "Tomorrow";
  const min = Math.floor(ms / 60_000);
  return min < 60 ? `Starts in ${min} min` : `Starts in ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}
