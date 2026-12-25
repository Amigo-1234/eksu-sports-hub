"use client";

import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";

/**
 * Public realtime: anonymous, cookie-less (never touches a staff session),
 * listen-only. Channels are private; RLS on realtime.messages allows the
 * public to receive `scores:live` and `match:{id}` but never to send.
 *
 * Messages are hints only. Every consumer refetches canonical state and
 * treats a hint's payload as "something changed at seq N".
 *
 * The Supabase library (≈63 KB compressed) is loaded on first use, after the
 * page is interactive, so pages that show no live data never download it.
 */
let client: Promise<SupabaseClient | null> | null = null;

export function publicClient(): Promise<SupabaseClient | null> {
  if (client) return client;
  const env = supabaseEnv();
  if (!env.ok) return Promise.resolve(null);
  client = import("@supabase/supabase-js").then(
    ({ createClient }) =>
      createClient(env.url, env.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "eksu-public-realtime" },
        realtime: { params: { eventsPerSecond: 5 } },
      }),
    () => {
      client = null; // offline while loading: the next poll or resume tries again
      return null;
    },
  );
  return client;
}

/**
 * Opens a channel once the client is loaded. The returned function closes it,
 * or cancels it if it was not open yet. A failed load reports "offline" and is
 * retried when the network or the tab comes back.
 */
function openChannel(open: (c: SupabaseClient) => RealtimeChannel, onOffline: () => void): () => void {
  let closed = false;
  let close: (() => void) | null = null;
  let starting = false;
  const start = async () => {
    if (closed || close || starting) return;
    starting = true;
    const c = await publicClient();
    starting = false;
    if (closed) return;
    if (!c) return onOffline();
    const channel = open(c);
    close = () => void c.removeChannel(channel);
  };
  void start();
  const stopResume = onResume(() => void start());
  return () => {
    closed = true;
    stopResume();
    close?.();
  };
}

export interface Hint {
  match_id: string;
  seq: number;
  kind?: string;
  status?: string;
}

export type ChannelState = "connecting" | "live" | "offline";

/**
 * Subscribe to hints on a topic. `onState(state, resubscribed)` reports
 * connection changes; `resubscribed` is true when a dropped channel came back
 * (callers must refetch — missed messages are never replayed).
 */
export function subscribeHints(
  topic: string,
  onHint: (hint: Hint) => void,
  onState: (state: ChannelState, resubscribed: boolean) => void,
): () => void {
  let subscribedBefore = false;
  onState("connecting", false);
  return openChannel((c) => c
    .channel(topic, { config: { private: true } })
    .on("broadcast", { event: "match_changed" }, (msg) => {
      const p = msg.payload as Partial<Hint> | undefined;
      if (p && typeof p.match_id === "string" && Number.isFinite(Number(p.seq))) {
        onHint({ match_id: p.match_id, seq: Number(p.seq), kind: p.kind, status: p.status });
      }
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        onState("live", subscribedBefore);
        subscribedBefore = true;
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        onState("offline", false);
      }
    }), () => onState("offline", false));
}

/** Calls `fn` on focus/visibility regain and when the network returns. */
export function onResume(fn: () => void): () => void {
  const vis = () => document.visibilityState === "visible" && fn();
  document.addEventListener("visibilitychange", vis);
  window.addEventListener("online", fn);
  return () => {
    document.removeEventListener("visibilitychange", vis);
    window.removeEventListener("online", fn);
  };
}

/**
 * Fan Zone channel (fan:{match|news}:{id}): "changed" hints (what = feed | games)
 * and emoji bursts from other fans. Listen-only; callers refetch on hints.
 */
export function subscribeFan(
  topic: string,
  handlers: { onChange: (what: "feed" | "games") => void; onBurst: (emoji: string) => void; onState: (state: ChannelState, resubscribed: boolean) => void },
): () => void {
  let subscribedBefore = false;
  handlers.onState("connecting", false);
  return openChannel((c) => c
    .channel(topic, { config: { private: true } })
    .on("broadcast", { event: "fan_changed" }, (msg) => {
      const what = (msg.payload as { what?: string } | undefined)?.what;
      handlers.onChange(what === "games" ? "games" : "feed");
    })
    .on("broadcast", { event: "fan_burst" }, (msg) => {
      const emoji = (msg.payload as { emoji?: string } | undefined)?.emoji;
      if (typeof emoji === "string") handlers.onBurst(emoji);
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        handlers.onState("live", subscribedBefore);
        subscribedBefore = true;
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        handlers.onState("offline", false);
      }
    }), () => handlers.onState("offline", false));
}
