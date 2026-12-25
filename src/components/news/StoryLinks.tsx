import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { GoArrow } from "@/components/ui/GoArrow";
import { matchHref } from "@/lib/match";
import type { StoryContext } from "@/lib/news/context";
import { teamPath } from "@/lib/seo";

const row = "group flex min-h-12 items-center gap-3 px-3.5 py-2 text-[15px] font-semibold hover:bg-subtle focus-visible:-outline-offset-2";

/** "In this story": the match, competition, teams and players an article is about. */
export function StoryLinks({ matchId, context, players }: { matchId: string | null; context: StoryContext | undefined; players: { name: string; href: string }[] }) {
  const teams = context?.teams ?? [];
  if (!matchId && !context?.competition && teams.length === 0 && players.length === 0) return null;
  return (
    <aside aria-labelledby="story-links" className="mt-8 overflow-hidden rounded-card border border-line bg-surface">
      <h2 id="story-links" className="border-b border-line bg-subtle/60 px-3.5 py-2.5 text-[12px] font-bold tracking-[0.05em] text-ink-muted uppercase">
        In this story
      </h2>
      <div className="divide-y divide-line">
        {matchId && (
          <Link href={matchHref(matchId)} prefetch={false} className={row}>
            <span className="min-w-0 flex-1">
              {teams.length === 2 ? `${teams[0].name} v ${teams[1].name}` : "Match centre"}
              <span className="block text-xs font-normal text-ink-muted">Score, line-ups and match events</span>
            </span>
            <GoArrow className="size-5 text-brand-fg" />
          </Link>
        )}
        {context?.competition && (
          <Link href={`/competitions/${context.competition.id}`} prefetch={false} className={row}>
            <span className="min-w-0 flex-1">
              {context.competition.name}
              <span className="block text-xs font-normal text-ink-muted">Fixtures, results and standings</span>
            </span>
            <GoArrow className="size-5 text-brand-fg" />
          </Link>
        )}
        {teams.slice(0, 4).map((t) => (
          <Link key={t.id} href={teamPath(t)} prefetch={false} className={row}>
            <TeamCrest team={t} size="sm" />
            <span className="min-w-0 flex-1 truncate">{t.name}</span>
            <GoArrow className="size-5 text-brand-fg" />
          </Link>
        ))}
        {players.length > 0 && (
          <p className="flex flex-wrap gap-x-3 gap-y-1 px-3.5 py-3 text-[15px]">
            <span className="text-ink-muted">Players:</span>
            {players.slice(0, 10).map((p) => (
              <Link key={p.href} href={p.href} prefetch={false} className="font-semibold text-brand-fg hover:underline">
                {p.name}
              </Link>
            ))}
          </p>
        )}
      </div>
    </aside>
  );
}
