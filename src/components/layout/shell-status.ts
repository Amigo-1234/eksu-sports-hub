"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/*
 * Live-match count and newest-article time for the header and bottom bar.
 * Fetched after the page is interactive, then again only when the visitor
 * moves to another page or returns to the tab and the copy is over a minute
 * old: there is no timer. Pages with live scores report their count here
 * straight away (reportLiveCount).
 */
export interface ShellStatus {
  live: number;
  /** Publication time (ms) of the newest article, or null. */
  news: number | null;
}

const EMPTY: ShellStatus = { live: 0, news: null };
const MAX_AGE_MS = 60_000;
let status = EMPTY;
let fetchedAt = 0;
let inFlight = false;
const listeners = new Set<() => void>();

function set(next: ShellStatus) {
  if (next.live === status.live && next.news === status.news) return;
  status = next;
  listeners.forEach((l) => l());
}

async function refresh() {
  if (inFlight || Date.now() - fetchedAt < MAX_AGE_MS) return;
  inFlight = true;
  try {
    const r = await fetch("/api/shell");
    if (r.ok) {
      const d = (await r.json()) as Partial<ShellStatus>;
      fetchedAt = Date.now();
      set({ live: Number(d.live) || 0, news: typeof d.news === "number" ? d.news : null });
    }
  } catch {
    /* offline: keep what is shown */
  } finally {
    inFlight = false;
  }
}

/** A page showing live scores knows the count first-hand. */
export function reportLiveCount(live: number) {
  set({ ...status, live });
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

export function useShellStatus(): ShellStatus {
  const pathname = usePathname();
  useEffect(() => void refresh(), [pathname]);
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  return useSyncExternalStore(subscribe, () => status, () => EMPTY);
}
