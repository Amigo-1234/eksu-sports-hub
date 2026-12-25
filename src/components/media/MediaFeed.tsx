import { getMatchRefs, getTeams } from "@/lib/data";
import type { MediaCard } from "@/lib/media/public";
import { MediaPost } from "./MediaCards";
import { MediaEngagement } from "./PostActions";

/** Posts one under another, with their team, match and tagged teams looked up once for the page. */
export async function MediaFeed({ items, pinnedId }: { items: MediaCard[]; pinnedId?: string }) {
  const [teams, refs] = await Promise.all([getTeams().catch(() => []), getMatchRefs(items.flatMap((p) => (p.matchId ? [p.matchId] : [])))]);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const matchName = (id: string | null) => {
    const r = id ? refs.get(id) : undefined;
    const [home, away] = r ? [teamById.get(r.homeTeamId), teamById.get(r.awayTeamId)] : [];
    return home && away ? `${home.shortName} v ${away.shortName}` : null;
  };
  return (
    <MediaEngagement ids={items.map((p) => p.id)}>
      <div className="space-y-3 sm:space-y-5">
      {items.map((p, i) => (
        <MediaPost
          key={p.id}
          item={p}
          team={p.teamId ? (teamById.get(p.teamId) ?? null) : null}
          tagged={p.taggedTeamIds.flatMap((id) => teamById.get(id) ?? [])}
          match={matchName(p.matchId)}
          priority={i === 0}
          pinned={p.id === pinnedId}
        />
      ))}
    </div>
    </MediaEngagement>
  );
}
