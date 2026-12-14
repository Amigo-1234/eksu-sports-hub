"use client";

import { StarIcon } from "@/components/ui/icons";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

export interface ExactHit {
  matchId: string;
  title: string; // "Galacticos 2–0 Telu FC"
}

const KEY = "eksu-exact-seen";
const COLORS = ["#f2b631", "#761530", "#ffffff", "#15803d", "#1d4ed8"];

const noop = () => () => {};
const readSeen = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
function markSeen(ids: string[]) {
  try {
    const seen: string[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    localStorage.setItem(
      KEY,
      JSON.stringify([...new Set([...seen, ...ids])].slice(-200)),
    );
  } catch {
    /* private mode */
  }
}

/**
 * One-time "You called it!" banner for exact scores this device has not
 * celebrated yet. Confetti only when the fan allows motion.
 */
export function ExactCelebration({ hits }: { hits: ExactHit[] }) {
  // Server render: "*" = no banner until the device's own list is read.
  const raw = useSyncExternalStore(noop, readSeen, () => "*");
  const [dismissed, setDismissed] = useState(false);
  const fresh = useMemo(() => {
    if (raw === "*") return [];
    let seen: string[] = [];
    try {
      seen = raw ? JSON.parse(raw) : [];
    } catch {
      seen = [];
    }
    return hits.filter((h) => !seen.includes(h.matchId));
  }, [raw, hits]);
  // Celebrated once: remembered when the fan leaves the page or dismisses it.
  useEffect(() => () => markSeen(fresh.map((h) => h.matchId)), [fresh]);

  const show = dismissed ? [] : fresh;
  if (!show.length) return null;
  return (
    <div
      role="status"
      className="relative overflow-hidden rounded-card border border-accent-400/70 bg-gradient-to-br from-accent-400/25 to-accent-400/5 px-4 py-4 motion-safe:animate-rise-in"
    >
      <div
        className="pointer-events-none absolute inset-0 hidden motion-safe:block"
        aria-hidden="true"
      >
        {Array.from({ length: 18 }, (_, i) => (
          <span
            key={i}
            className="absolute top-0 block h-2.5 w-1.5 rounded-sm"
            style={
              {
                left: `${(i * 53) % 100}%`,
                background: COLORS[i % COLORS.length],
                animation: `wl-fall ${1.6 + (i % 5) * 0.25}s ${(i % 6) * 0.12}s ease-in forwards`,
                "--wl-drift": `${((i % 7) - 3) * 14}px`,
                "--wl-spin": `${360 + (i % 4) * 120}deg`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <div className="relative flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-700 text-white motion-safe:animate-saved" aria-hidden="true">
          <StarIcon size={20} filled />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-extrabold">
            You called it! +3
          </p>
          <p className="text-sm text-ink-muted">
            Exact score: {show.map((h) => h.title).join(", ")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            markSeen(fresh.map((h) => h.matchId));
            setDismissed(true);
          }}
          className="rounded-full px-2 text-lg text-ink-muted hover:text-ink"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
    </div>
  );
}
