import type { MatchSummary } from "@/lib/types";
import { formatShortDate } from "@/lib/format";

/**
 * Season at a glance: first and last scheduled match, and how much of the
 * programme has been played (finished matches out of all scheduled ones,
 * postponed/cancelled excluded). Derived from fixtures only.
 */
export function SeasonProgress({ matches }: { matches: MatchSummary[] }) {
  const counted = matches.filter((m) => m.status !== "CANCELLED");
  if (counted.length === 0) return null;
  const sorted = [...counted].sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt));
  const played = counted.filter((m) => m.status === "FULL_TIME").length;
  const pct = Math.round((played / counted.length) * 100);
  return (
    <div className="mt-2 max-w-md">
      <div className="flex items-center justify-between text-[11px] font-bold text-ink-muted tabular-nums">
        <span>{formatShortDate(sorted[0].kickoffAt)}</span>
        <span>
          {played}/{counted.length} played
        </span>
        <span>{formatShortDate(sorted[sorted.length - 1].kickoffAt)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Season progress">
        <div className="h-full rounded-full bg-brand-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
