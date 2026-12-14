import { StarIcon } from "@/components/ui/icons";
import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { pointsLabel, type BoardHistory } from "@/lib/fan/league";
import { formatShortDate } from "@/lib/format";
import { matchHref } from "@/lib/match";
import type { MatchSummary } from "@/lib/types";

const TONE: Record<string, string> = {
  exact: "bg-accent-400 text-ink",
  result: "bg-win/15 text-win",
  miss: "bg-subtle text-ink-muted",
  void: "bg-subtle text-ink-muted line-through",
  pending: "bg-brand-50 text-brand-fg",
};

/** "Your prediction vs actual result", newest first. */
export function PredictionHistory({ items }: { items: { h: BoardHistory; m: MatchSummary }[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {items.map(({ h, m }) => {
        const label = pointsLabel(h.points, h.state);
        return (
          <li key={h.match_id}>
            <Link href={matchHref(m.id)} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 hover:bg-subtle">
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-bold">
                  <TeamCrest team={m.homeTeam} size="xs" />
                  <span className="truncate">{m.homeTeam.shortName}</span>
                  <span className="text-ink-faint">v</span>
                  <TeamCrest team={m.awayTeam} size="xs" />
                  <span className="truncate">{m.awayTeam.shortName}</span>
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-muted">
                  <span>{formatShortDate(h.kickoff)}</span>
                  <span>
                    You: <b className="text-ink tabular-nums">{h.home}–{h.away}</b>
                  </span>
                  {h.final_home != null && (
                    <span>
                      Final: <b className="text-ink tabular-nums">{h.final_home}–{h.final_away}</b>
                    </span>
                  )}
                </span>
              </span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${TONE[label.tone]}`}>
                {label.tone === "exact" && <StarIcon size={12} filled className="-mt-0.5 mr-1 inline" />}
                {label.text}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
