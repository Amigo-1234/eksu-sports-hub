import "server-only";
import { parseNewsFeed, type NewsItem, type NewsPage } from "./feed";
import { allStories } from "./dashboard";
import { contextLabel, storyContexts, type StoryContext } from "./context";
import type { NewsCategory } from "./feed";
import type { Story } from "./stories";

/**
 * Server-side, read-only fetch of published Sports News previews from Amigo
 * World. Configured with AMIGO_NEWS_FEED_URL (a public, read-only feed: no
 * credentials). Unset → "unconfigured" (news UI stays hidden). Any failure or
 * slow response → "unavailable" (the rest of the site is unaffected).
 * Cached for 5 minutes, so unpublished stories drop out within that window.
 */
const REVALIDATE_SECONDS = 300;
const TIMEOUT_MS = 3000;
export const NEWS_PAGE_SIZE = 12;

export async function getNews({ page = 1, limit = NEWS_PAGE_SIZE, category = null }: { page?: number; limit?: number; category?: NewsCategory | null } = {}): Promise<NewsPage> {
  const feed = process.env.AMIGO_NEWS_FEED_URL;
  if (!feed) {
    // Amigo World not launched yet: stories published on EKSU Sports Hub itself
    // (in code, plus those published from the admin dashboard).
    const all = (await allStories()).filter((s) => !category || s.category === category);
    const start = (Math.max(1, Math.floor(page)) - 1) * limit;
    const shown = all.slice(start, start + limit);
    return { status: "ok", items: await storyItems(shown), hasMore: all.length > start + limit, total: all.length };
  }
  let articleHost: string | null = null;
  try {
    const origin = process.env.AMIGO_WORLD_ORIGIN;
    articleHost = origin ? new URL(origin).host : null;
    const url = new URL(feed);
    url.searchParams.set("page", String(Math.max(1, Math.floor(page))));
    url.searchParams.set("limit", String(Math.min(50, Math.max(1, Math.floor(limit)))));
    const res = await fetch(url, {
      next: { revalidate: REVALIDATE_SECONDS, tags: ["sports-news"] },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    if (!res.ok) return { status: "unavailable", items: [], hasMore: false };
    const feedPage = parseNewsFeed(await res.json(), articleHost);
    return { status: "ok", ...feedPage, items: category ? feedPage.items.filter((i) => i.category === category) : feedPage.items };
  } catch {
    return { status: "unavailable", items: [], hasMore: false };
  }
}

/** A Sports Hub story as a preview card (full story at /news/<id> on this site). */
export function storyItem(s: Story, context?: StoryContext): NewsItem {
  return {
    id: s.id,
    headline: s.headline,
    summary: s.summary,
    category: s.category,
    kind: s.kind,
    publishedAt: s.publishedAt,
    url: `/news/${s.id}`,
    imageUrl: s.image?.src ?? null,
    imageAlt: s.image?.alt ?? "",
    imageCredit: s.imageCredit,
    featured: s.featured,
    matchId: s.matchId,
    teamId: null,
    competitionId: null,
    context: contextLabel(context),
  };
}

/** Preview cards with their competition or team labels. */
export async function storyItems(stories: Story[]): Promise<NewsItem[]> {
  const contexts = await storyContexts(stories);
  return stories.map((s) => storyItem(s, contexts.get(s.id)));
}
