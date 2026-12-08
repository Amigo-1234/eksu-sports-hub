"use client";

import { useEffect, useSyncExternalStore } from "react";
import { rankMove } from "@/lib/fan/league";

/*
 * Rank movement since this device last looked at this table. The previous
 * rank is remembered on the device only; the rank itself comes from the server.
 * The comparison point is kept for a day, so the arrow survives a refresh.
 */

const noop = () => () => {};
const read = (key: string) => () => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export function RankMove({
  scope,
  rank,
}: {
  scope: string;
  rank: number | null;
}) {
  const key = `eksu-rank:${scope}`;
  const raw = useSyncExternalStore(noop, read(key), () => null);
  let saved: { rank: number; at: number } | null = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const move = rankMove(saved?.rank ?? null, rank);

  useEffect(() => {
    if (rank == null) return;
    if (!saved || saved.rank === rank || Date.now() - saved.at > 86_400_000) {
      try {
        localStorage.setItem(key, JSON.stringify({ rank, at: Date.now() }));
      } catch {
        /* private mode */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the rank or table changes
  }, [key, rank]);

  if (!move) return null;
  const up = move > 0;
  return (
    <span
      className={`ml-1 inline-flex items-center rounded-full px-1.5 py-0.5 align-middle text-[11px] font-extrabold ${up ? "bg-win/15 text-win" : "bg-live-soft text-live"}`}
      title="Since your last visit"
    >
      {up ? "▲" : "▼"} {Math.abs(move)}
      <span className="sr-only">
        {up ? " places up" : " places down"} since your last visit
      </span>
    </span>
  );
}
