import { CapIcon } from "@/components/ui/icons";
import type { FacultyRow } from "@/lib/fan/league";

const MEDAL = ["bg-accent-400 text-ink", "bg-[#c0c4cc] text-ink", "bg-[#d39a6a] text-ink"];

/** Faculty Supporters table: ranked by smoothed average points per active fan. */
export function FacultyTable({ rows, mine }: { rows: FacultyRow[]; mine: string | null }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-line-strong bg-surface px-5 py-7 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-subtle text-brand-fg" aria-hidden="true">
          <CapIcon size={26} />
        </span>
        <p className="mt-2 font-display text-lg font-extrabold">No faculty has fans yet</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">Be the first to fly your faculty&apos;s flag. Pick it above and your predictions start counting for it.</p>
      </div>
    );
  }
  return (
    <ol className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card" aria-label="Faculty supporters table">
      {rows.map((r) => (
        <li key={r.faculty_id} className={`grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3 ${r.faculty_id === mine ? "bg-brand-50" : ""}`}>
          <span className={`grid size-8 place-items-center rounded-full text-sm font-extrabold tabular-nums ${MEDAL[r.rank - 1] ?? "text-ink-muted"}`}>{r.rank}</span>
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold text-canvas">{r.code}</span>
              <span className="truncate font-bold">{r.name}</span>
              {r.faculty_id === mine && <span className="rounded bg-brand-700 px-1 text-[10px] font-bold text-white uppercase">Yours</span>}
            </span>
            <span className="mt-0.5 block text-xs text-ink-faint">
              {r.supporters} {r.supporters === 1 ? "fan" : "fans"} · {r.points} pts · {r.accuracy != null ? `${r.accuracy}% accuracy` : "no results yet"}
            </span>
          </span>
          <span className="text-right">
            <span className="block font-display text-xl leading-none font-extrabold tabular-nums">{r.avg.toFixed(1)}</span>
            <span className="text-[10px] font-bold text-ink-faint uppercase">avg / fan</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
