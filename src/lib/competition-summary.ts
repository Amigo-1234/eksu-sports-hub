import { groupCompetitions, type CompSummary } from "@/lib/competition-groups";
import { isFinished, isLive } from "@/lib/status";
import type { Competition, MatchSummary } from "@/lib/types";

/** Per-competition activity (matches, played, live, next kick-off) from a list of matches. */
export function summarizeCompetitions(competitions: Competition[], matches: MatchSummary[], now: number) {
  const byComp = new Map<string, MatchSummary[]>();
  for (const m of matches) byComp.set(m.competitionId, [...(byComp.get(m.competitionId) ?? []), m]);
  const nextMatch = new Map<string, MatchSummary>();
  const summaries: CompSummary[] = competitions.map((c) => {
    const ms = byComp.get(c.id) ?? [];
    const upcoming = ms
      .filter((m) => m.status === "SCHEDULED" && Date.parse(m.kickoffAt) >= now - 3 * 3_600_000)
      .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt));
    const played = ms.filter((m) => isFinished(m.status));
    if (upcoming[0]) nextMatch.set(c.id, upcoming[0]);
    return {
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      format: c.format,
      teams: c.teamIds.length,
      matches: ms.length,
      played: played.length,
      live: ms.filter((m) => isLive(m.status)).length,
      next: upcoming[0]?.kickoffAt ?? null,
      last: played.map((m) => m.kickoffAt).sort().at(-1) ?? null,
    };
  });
  return { summaries, nextMatch };
}

/** Competitions most worth a tap first: VC Cup, in season, then other leagues and cups (friendlies left out). */
export function relevantCompetitions(competitions: Competition[], matches: MatchSummary[], now: number): Competition[] {
  const { summaries } = summarizeCompetitions(competitions, matches, now);
  const g = groupCompetitions(summaries, now);
  const byId = new Map(competitions.map((c) => [c.id, c]));
  return [g.featured, ...g.inSeason, ...g.other].flatMap((s) => (s ? [byId.get(s.id)!] : []));
}
