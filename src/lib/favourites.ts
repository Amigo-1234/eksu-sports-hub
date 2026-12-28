import { isLive } from "./status";
import type { MatchSummary, Team } from "./types";

/** What /api/favourites returns for starred ids. */
export interface FavouriteDetails {
  matches: MatchSummary[];
  players: {
    id: string;
    name: string;
    path: string;
    shirtNumber: number | null;
    position: string | null;
    team: Pick<Team, "name" | "colors"> | null;
  }[];
}

export interface FavouriteGames {
  live: MatchSummary[];
  /** Soonest first. */
  next: MatchSummary[];
  /** Latest first; includes matches that were called off or have no result yet. */
  past: MatchSummary[];
}

/** Sort matches into live / coming up / earlier, each match once. */
export function favouriteGames(matches: MatchSummary[], now: number): FavouriteGames {
  const list = [...new Map(matches.map((m) => [m.id, m])).values()];
  const live = list.filter((m) => isLive(m.status));
  const next = list.filter((m) => m.status === "SCHEDULED" && Date.parse(m.kickoffAt) > now - 3 * 3_600_000);
  const past = list.filter((m) => !live.includes(m) && !next.includes(m));
  const asc = (a: MatchSummary, b: MatchSummary) => a.kickoffAt.localeCompare(b.kickoffAt);
  return { live: live.sort(asc), next: next.sort(asc), past: past.sort((a, b) => asc(b, a)) };
}
