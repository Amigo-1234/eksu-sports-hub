import "server-only";
import { createClient } from "@supabase/supabase-js";
import { DATA_SOURCE_KIND } from "@/lib/data";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { supabaseEnv } from "@/lib/supabase/env";
import type { NewsCategory } from "./feed";
import { newsImageUrl, parseNewsImages } from "./media";
import { publishedStories, type Story } from "./stories";

/*
 * Stories published from the admin dashboard (table news_posts), merged with
 * the stories published in code (./stories.ts) into one Sports News feed.
 * Reads run as the anonymous role, so RLS returns only PUBLISHED posts whose
 * publish time has passed. Fail-safe: any error → no dashboard stories, and
 * the code stories still show. Admin news actions invalidate the cache tags.
 */

export const NEWS_TAG = "sports-news";
const TTL = 60;
const BASE_COLUMNS = "slug, title, summary, body, category, kind, published_at, pinned, match_id, images, team_ids, competition_id";
const COLUMNS = `${BASE_COLUMNS}, seo_title, seo_description`;

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */
function toStory(r: any): Story {
  const photos = (parseNewsImages(r.images) ?? []).map((i) => ({
    src: newsImageUrl(i.path), alt: i.alt, width: i.width, height: i.height, ...(i.caption ? { caption: i.caption } : {}),
  }));
  return {
    id: r.slug,
    published: true,
    featured: Boolean(r.pinned),
    category: r.category as NewsCategory,
    kind: r.kind === "opinion" ? "opinion" : "report",
    publishedAt: r.published_at,
    headline: r.title,
    summary: r.summary ?? "",
    // Blank lines separate paragraphs.
    body: String(r.body ?? "")
      .replace(/\r\n/g, "\n")
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
      .filter(Boolean),
    image: photos[0] ?? null,
    gallery: photos.slice(1),
    imageCredit: null,
    matchId: r.match_id ?? null,
    teamIds: Array.isArray(r.team_ids) ? r.team_ids : [],
    competitionId: r.competition_id ?? null,
    seoTitle: r.seo_title || null,
    seoDescription: r.seo_description || null,
  };
}

function client() {
  const env = supabaseEnv();
  if (DATA_SOURCE_KIND !== "live" || !env.ok) return null;
  return createClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: TTL, tags: [NEWS_TAG, PUBLIC_DATA_TAG] } }) },
  });
}

async function dashboardStories(strict = false): Promise<Story[]> {
  const db = client();
  if (!db) return [];
  try {
    const query = (cols: string) => db.from("news_posts").select(cols).order("published_at", { ascending: false }).limit(200);
    let { data, error } = await query(COLUMNS);
    // Database not migrated yet (no SEO columns): keep the stories, without SEO overrides.
    if (error?.code === "42703") ({ data, error } = await query(BASE_COLUMNS));
    if (error) throw error;
    return (data ?? []).map(toStory);
  } catch (e) {
    if (strict) throw e instanceof Error ? e : new Error(String(e));
    console.error("[news] dashboard stories unavailable:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Every published story, newest first. A code story wins if an id is ever shared. */
export async function allStories(opts: { strict?: boolean } = {}): Promise<Story[]> {
  const code = publishedStories();
  const ids = new Set(code.map((s) => s.id));
  const dash = (await dashboardStories(opts.strict)).filter((s) => !ids.has(s.id));
  return [...code, ...dash].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

/** One story, or null when it does not exist. Throws when that can't be known (so "not found" is never cached by mistake). */
export async function findStory(id: string): Promise<Story | null> {
  const code = publishedStories().find((s) => s.id === id);
  return code ?? (await allStories({ strict: true })).find((s) => s.id === id) ?? null;
}
