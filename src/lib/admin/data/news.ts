import "server-only";
import { aiMode, GEMINI_MODEL, personalDataAllowed, PER_DAY_ADMIN, PER_DAY_SITE, startOfWatDay } from "@/lib/ai/gemini";
import { searchTerm } from "../search";
import { adminDb, must } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

export interface AdminNewsPost {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  status: "DRAFT" | "PUBLISHED";
  published_at: string | null;
  pinned: boolean;
  category: string;
  kind: "report" | "opinion";
  match_id: string | null;
  /** null: written automatically (full-time match report). */
  created_by: string | null;
  updated_at: string;
  images: { path: string; alt: string; caption?: string; width: number; height: number }[];
  team_ids: string[];
  competition_id: string | null;
  seo_title: string | null;
  seo_description: string | null;
  player_ids: string[];
}

export interface NewsMatchOption {
  id: string;
  label: string;
}

const COLS = "id, slug, title, summary, body, status, published_at, pinned, category, kind, match_id, updated_at, images, team_ids, competition_id, seo_title, seo_description, player_ids, created_by";

export type NewsView = "draft" | "auto" | "scheduled" | "published";
export type NewsListRow = Pick<AdminNewsPost, "id" | "slug" | "title" | "status" | "published_at" | "pinned" | "category" | "created_by" | "updated_at" | "match_id">;

/** One page of stories without their text, plus how many wait in each view. */
export async function pageNews(f: { view?: NewsView; category?: string; q?: string }, page: number, size: number): Promise<{ rows: NewsListRow[]; total: number; counts: Record<NewsView | "all", number> }> {
  const { db } = await adminDb();
  const now = new Date().toISOString();
  const pick = <T,>(query: T, view?: NewsView): T => {
    const q = query as any;
    if (view === "draft") return q.eq("status", "DRAFT");
    if (view === "auto") return q.eq("status", "DRAFT").is("created_by", null).eq("category", "MATCH_REPORT");
    if (view === "scheduled") return q.eq("status", "PUBLISHED").gt("published_at", now);
    if (view === "published") return q.eq("status", "PUBLISHED").lte("published_at", now);
    return q;
  };
  const count = async (view?: NewsView) => {
    const r = await pick(db.from("news_posts").select("id", { count: "exact", head: true }), view);
    return r.error ? 0 : (r.count ?? 0);
  };
  let q = pick(db.from("news_posts").select("id, slug, title, status, published_at, pinned, category, created_by, updated_at, match_id", { count: "exact" }), f.view)
    .order("published_at", { ascending: false, nullsFirst: true })
    .order("updated_at", { ascending: false })
    .range((page - 1) * size, page * size - 1);
  if (f.category) q = q.eq("category", f.category);
  const term = searchTerm(f.q);
  if (term) q = q.ilike("title", `%${term}%`);
  const [res, all, draft, auto, scheduled, published] = await Promise.all([q, count(), count("draft"), count("auto"), count("scheduled"), count("published")]);
  const counts = { all, draft, auto, scheduled, published };
  if (res.error && (res.error as { code?: string }).code === "PGRST103") return { rows: [], total: 0, counts };
  return { rows: must(res, "news") as unknown as NewsListRow[], total: res.count ?? 0, counts };
}

export async function getNewsPost(id: string): Promise<AdminNewsPost | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { db } = await adminDb();
  return must(await db.from("news_posts").select(COLS).eq("id", id).maybeSingle(), "news post") as AdminNewsPost | null;
}

/** Recent and upcoming official fixtures a story can be linked to. */
export async function newsMatchOptions(): Promise<NewsMatchOption[]> {
  const { db } = await adminDb();
  const from = new Date(Date.now() - 21 * 864e5).toISOString();
  const to = new Date(Date.now() + 90 * 864e5).toISOString();
  const rows = must(
    await db
      .from("matches")
      .select("id, scheduled_at, round_label, home:home_team_id(short_name), away:away_team_id(short_name), competition:competition_id(short_name, status)")
      // No is_demo filter: admins cannot read that column (column-level grant), and
      // filtering on it made the whole query fail ("Could not load matches").
      .gte("scheduled_at", from)
      .lte("scheduled_at", to)
      .order("scheduled_at"),
    "matches",
  ) as any[];
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return rows
    .filter((r) => r.competition?.status !== "DRAFT")
    .map((r) => ({ id: r.id, label: `${fmt.format(new Date(r.scheduled_at))} · ${r.home?.short_name} v ${r.away?.short_name} (${r.competition?.short_name})` }));
}

export interface NewsRefOption {
  id: string;
  label: string;
}

/** Active teams, non-draft competitions and squad players a story can be linked to. */
export async function newsRefOptions(): Promise<{ teams: NewsRefOption[]; competitions: NewsRefOption[]; players: NewsRefOption[] }> {
  const { db } = await adminDb();
  const [teams, comps, squad] = await Promise.all([
    db.from("teams").select("id, name").eq("active", true).order("name"),
    db.from("competitions").select("id, name").neq("status", "DRAFT").order("created_at", { ascending: false }),
    // Names only (never matric numbers): players on the squads of active teams.
    db.from("squad_players").select("player:player_id(id, display_name, is_placeholder), squad:squad_id(team:team_id(short_name, active))").limit(3000),
  ]);
  const players = new Map<string, string>();
  for (const r of ((squad.data ?? []) as any[])) {
    const p = r.player;
    const team = r.squad?.team;
    if (!p?.display_name || p.is_placeholder || !team?.active || players.has(p.id)) continue;
    players.set(p.id, `${p.display_name} (${team.short_name})`);
  }
  return {
    teams: ((must(teams, "teams") as any[]) ?? []).map((t) => ({ id: t.id, label: t.name })),
    competitions: ((must(comps, "competitions") as any[]) ?? []).map((c) => ({ id: c.id, label: c.name })),
    players: [...players].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label)),
  };
}

/** AI Newsroom state for the editor and the news list: mode, model and today's usage. */
export async function newsAiStatus() {
  const { admin, db } = await adminDb();
  const day = startOfWatDay();
  const [mine, site, month] = await Promise.all([
    db.from("news_ai_usage").select("id", { count: "exact", head: true }).eq("admin_id", admin.id).gte("created_at", day),
    db.from("news_ai_usage").select("id", { count: "exact", head: true }).gte("created_at", day),
    db.from("news_ai_usage").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()),
  ]);
  return {
    mode: aiMode(),
    model: GEMINI_MODEL,
    paid: personalDataAllowed(),
    usedToday: mine.count ?? 0,
    adminDailyLimit: PER_DAY_ADMIN,
    siteToday: site.count ?? 0,
    siteDailyLimit: PER_DAY_SITE,
    last30Days: month.count ?? 0,
  };
}
