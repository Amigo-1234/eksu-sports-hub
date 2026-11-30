"use client";

import { useRef } from "react";
import { operatorActions } from "@/lib/operator/actions";
import type { AssignmentSeed, OpMatchState, Side, StatKey } from "@/lib/operator/types";

const ROWS: { key: StatKey; label: string }[] = [
  { key: "corners", label: "Corner" },
  { key: "shots_on", label: "Shot on target" },
  { key: "shots_off", label: "Shot off target" },
  { key: "shots_blocked", label: "Blocked shot" },
  { key: "fouls", label: "Foul" },
  { key: "offsides", label: "Offside" },
  { key: "saves", label: "Save" },
];

/** Same button twice inside this window is treated as an accidental double tap. */
const BOUNCE_MS = 700;

/**
 * One-tap match statistics: a big + per team per stat, the count, and a small
 * − to take one back. Stats never recorded stay "unavailable" on the site.
 */
export function StatsPad({ seed, state, onError }: { seed: AssignmentSeed; state: OpMatchState; onError: (msg: string) => void }) {
  const last = useRef<{ k: string; at: number } | null>(null);
  const tap = (side: Side, stat: StatKey, delta: 1 | -1, t: number) => {
    const k = `${side}:${stat}:${delta}`;
    if (last.current && last.current.k === k && t - last.current.at < BOUNCE_MS) return;
    last.current = { k, at: t };
    const r = operatorActions.recordStat(state.matchId, side, stat, delta);
    if (!r.ok) onError(r.reason);
    else if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(15);
  };
  const count = (side: Side, stat: StatKey) => state.stats?.[side]?.[stat];
  const { homeTeam, awayTeam } = seed.match;

  const cell = (side: Side, stat: StatKey) => {
    const n = count(side, stat);
    return (
      <div className="flex items-stretch gap-1">
        <button
          type="button"
          onClick={(ev) => tap(side, stat, 1, ev.timeStamp)}
          aria-label={`Add ${ROWS.find((r) => r.key === stat)!.label.toLowerCase()} for ${side === "home" ? homeTeam.shortName : awayTeam.shortName}`}
          className="flex h-14 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-surface font-display text-2xl font-extrabold tabular-nums active:bg-subtle"
        >
          <span aria-hidden="true" className="text-base text-ink-muted">+</span>
          {n ?? "–"}
        </button>
        <button
          type="button"
          onClick={(ev) => tap(side, stat, -1, ev.timeStamp)}
          disabled={!n}
          aria-label={`Remove one`}
          className="w-9 rounded-xl border border-line text-lg font-bold text-ink-muted disabled:opacity-30"
        >
          −
        </button>
      </div>
    );
  };

  return (
    <section aria-labelledby="stats-h" className="mt-5">
      <h2 id="stats-h" className="mb-2 font-display text-xl font-extrabold tracking-tight uppercase">Match stats</h2>
      <div className="grid grid-cols-2 gap-x-2 pb-1 text-center text-xs font-extrabold uppercase">
        <span className="truncate">{homeTeam.shortName}</span>
        <span className="truncate">{awayTeam.shortName}</span>
      </div>
      <div className="space-y-2.5">
        {ROWS.map((r) => (
          <div key={r.key}>
            <p className="mb-1 text-center text-xs font-bold tracking-wide text-ink-muted uppercase">{r.label}</p>
            <div className="grid grid-cols-2 gap-2">
              {cell("home", r.key)}
              {cell("away", r.key)}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-faint">Only tap what you actually saw. Untracked stats show as unavailable on the site, never as 0.</p>
    </section>
  );
}
