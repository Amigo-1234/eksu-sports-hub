"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toEvent, toPublicClock, toPublicStatus } from "@/lib/data/supabase/map";
import { onResume, publicClient, subscribeHints } from "@/lib/realtime/client";
import { setServerTime } from "@/lib/realtime/serverTime";
import { reportLiveCount } from "@/components/layout/shell-status";
import { ScoresCtx, type LiveScore } from "./scores-context";

const SAFETY_POLL_MS = 30_000;
/** No match in play: realtime hints still arrive instantly; the safety poll can be slow. */
const IDLE_POLL_MS = 120_000;
const DEBOUNCE_MS = 250;
const REFRESH_AGAIN_MS = 8_000;
const REFRESH_TRIES = 5;

/* eslint-disable @typescript-eslint/no-explicit-any -- RPC payload is mapped explicitly below. */

/**
 * Live score board for Home and /live. Listens to `scores:live`; any hint
 * newer than what is shown (or a reconnect / resume / safety poll) refetches
 * `public_live_scores`. Scores, clocks and last events update in place; when
 * the set of live matches changes (kick-off, full-time) the server lists are
 * re-rendered with router.refresh().
 */
export function LiveScoresProvider({
  enabled,
  renderedLiveIds,
  children,
}: {
  enabled: boolean;
  renderedLiveIds: string[];
  children: ReactNode;
}) {
  const router = useRouter();
  const [scores, setScores] = useState<ReadonlyMap<string, LiveScore>>(new Map());
  const seqs = useRef(new Map<string, number>());
  const renderedKey = useMemo(() => [...renderedLiveIds].sort().join(","), [renderedLiveIds]);
  const renderedRef = useRef(renderedKey);
  /** The live set the page is being refreshed for, and the next try. */
  const wanted = useRef<string | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const liveCount = useRef<number | null>(null);

  useEffect(() => {
    renderedRef.current = renderedKey;
  }, [renderedKey]);

  /**
   * Re-render the server lists for a new live set. A page kept ready-made can
   * answer with a copy from just before the change, so ask again until the set
   * matches (a few times at most).
   */
  const refreshFor = useCallback(
    function run(liveKey: string, attempt = 0) {
      if (retry.current) clearTimeout(retry.current);
      if (attempt >= REFRESH_TRIES || renderedRef.current === liveKey || wanted.current !== liveKey) return;
      router.refresh();
      retry.current = setTimeout(() => run(liveKey, attempt + 1), REFRESH_AGAIN_MS);
    },
    [router],
  );

  const fetchBoard = useCallback(async () => {
    const c = await publicClient();
    if (!c || inFlight.current) return;
    inFlight.current = true;
    try {
      const sentAt = Date.now();
      const { data, error } = await c.rpc("public_live_scores");
      if (error || !data) return;
      setServerTime(data.server_time, sentAt);
      const next = new Map<string, LiveScore>();
      for (const m of data.matches as any[]) {
        const seq = Number(m.seq ?? 0);
        if (seq < (seqs.current.get(m.id) ?? 0)) continue; // never go backwards
        seqs.current.set(m.id, seq);
        const status = toPublicStatus(m.status);
        next.set(m.id, {
          status,
          score: { home: Number(m.home_score), away: Number(m.away_score) },
          clock: toPublicClock(m),
          periodStartedAt: status === "LIVE_FIRST_HALF" || status === "LIVE_SECOND_HALF" ? m.period_started_at : null,
          seq,
          lastEvent: m.last_event ? toEvent(m.last_event, m.id) : null,
        });
      }
      setScores(next);
      liveCount.current = next.size;
      reportLiveCount(next.size);
      const liveKey = [...next.keys()].sort().join(",");
      if (liveKey !== renderedRef.current && wanted.current !== liveKey) {
        wanted.current = liveKey; // once per distinct live set
        refreshFor(liveKey);
      }
    } finally {
      inFlight.current = false;
    }
  }, [refreshFor]);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void fetchBoard(), DEBOUNCE_MS);
  }, [fetchBoard]);

  useEffect(() => {
    if (!enabled) return;
    // Nothing in play: let the page finish loading before the realtime code (60 KB) starts.
    let unsubscribe: (() => void) | null = null;
    const start = () => {
      unsubscribe ??= subscribeHints(
      "scores:live",
      (hint) => {
        const known = seqs.current.get(hint.match_id);
        if (known === undefined || hint.seq > known) schedule(); // duplicates ignored
      },
      (state) => {
        if (state === "live") schedule(); // first subscribe or reconnect: catch up
      },
      );
    };
    const cancelStart = renderedRef.current === "" ? afterLoad(start) : (start(), null);
    const stopResume = onResume(schedule);
    let lastPoll = Date.now();
    const poll = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      // Unknown yet, or a match in play (fetched or rendered by the server): poll at the live rate.
      const anyLive = liveCount.current !== 0 || renderedRef.current !== "";
      if (!anyLive && Date.now() - lastPoll < IDLE_POLL_MS) return;
      lastPoll = Date.now();
      schedule();
    }, SAFETY_POLL_MS);
    return () => {
      cancelStart?.();
      unsubscribe?.();
      stopResume();
      clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
      if (retry.current) clearTimeout(retry.current);
    };
  }, [enabled, schedule]);

  return <ScoresCtx.Provider value={scores}>{children}</ScoresCtx.Provider>;
}

/** Runs `fn` once the page has loaded and the browser is idle. Returns a cancel function. */
function afterLoad(fn: () => void): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  const go = () => (t = setTimeout(fn, 800));
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
  return () => {
    clearTimeout(t);
    window.removeEventListener("load", go);
  };
}
