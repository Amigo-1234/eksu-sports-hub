"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { call } from "@/components/fan/FanZone";
import { IntentLink } from "@/components/ui/IntentLink";
import { CommentIcon, HeartIcon } from "@/components/ui/icons";
import type { MediaCounts } from "@/lib/fan/types";
import { ShareButton } from "./ShareButton";

const Engagement = createContext<{ counts: Record<string, MediaCounts>; like: (id: string) => void } | null>(null);

/** Likes and comment totals for all posts on a page, fetched once (not once per post, never polled). */
export function MediaEngagement({ ids, children }: { ids: string[]; children: ReactNode }) {
  const [counts, setCounts] = useState<Record<string, MediaCounts>>({});
  const key = ids.join(",");

  const load = useCallback(
    () =>
      fetch(`/api/fan/media?ids=${key}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setCounts(d))
        .catch(() => {}),
    [key],
  );
  useEffect(() => {
    if (key) void load();
  }, [key, load]);

  const like = useCallback(
    async (id: string) => {
      const was = counts[id] ?? { likes: 0, liked: false, comments: 0 };
      setCounts((c) => ({ ...c, [id]: { ...was, liked: !was.liked, likes: Math.max(0, was.likes + (was.liked ? -1 : 1)) } }));
      const r = await call("media", id, { action: was.liked ? "unlike" : "like" }).catch(() => null);
      setCounts((c) => ({ ...c, [id]: r?.ok ? { likes: r.data.likes, liked: r.data.liked, comments: r.data.comment_count } : was }));
    },
    [counts],
  );
  return <Engagement.Provider value={{ counts, like }}>{children}</Engagement.Provider>;
}

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n));

/** Like, comment and share, under the picture. Without a provider (the editor's preview) they only show. */
export function PostActions({ id, href, title, children }: { id: string; href: string; title: string; children?: ReactNode }) {
  const ctx = useContext(Engagement);
  const c = ctx?.counts[id];
  const btn = "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-bold hover:bg-subtle";
  return (
    <div className="flex items-center px-1.5 pt-1">
      <button type="button" onClick={() => ctx?.like(id)} aria-pressed={c?.liked ?? false} aria-label={`Like${c?.likes ? `, ${c.likes} so far` : ""}`} className={`${btn} transition-transform active:scale-90 ${c?.liked ? "text-live" : ""}`}>
        <HeartIcon size={22} filled={c?.liked} />
        {!!c?.likes && <span className="tabular-nums">{compact(c.likes)}</span>}
      </button>
      <IntentLink href={`${href}#comments`} aria-label={`Comments${c?.comments ? `, ${c.comments} so far` : ""}`} className={btn}>
        <CommentIcon size={21} />
        {!!c?.comments && <span className="tabular-nums">{compact(c.comments)}</span>}
      </IntentLink>
      <ShareButton path={href} title={title} className={btn} />
      <span className="flex-1" />
      {children}
    </div>
  );
}
