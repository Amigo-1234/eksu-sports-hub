import "server-only";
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
  updated_at: string;
  images: { path: string; alt: string; caption?: string; width: number; height: number }[];
  team_ids: string[];
  competition_id: string | null;
}

export interface NewsMatchOption {
  id: string;
  label: string;
}

const COLS = "id, slug, title, summary, body, status, published_at, pinned, category, kind, match_id, updated_at, images, team_ids, competition_id";

export async function listNewsPosts(): Promise<AdminNewsPost[]> {
  const { db } = await adminDb();
  return must(
    await db.from("news_posts").select(COLS).order("published_at", { ascending: false, nullsFirst: true }).order("updated_at", { ascending: false }),
    "news",
  ) as AdminNewsPost[];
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

/** Active teams and non-draft competitions a story can be linked to. */
export async function newsRefOptions(): Promise<{ teams: NewsRefOption[]; competitions: NewsRefOption[] }> {
  const { db } = await adminDb();
  const [teams, comps] = await Promise.all([
    db.from("teams").select("id, name").eq("active", true).order("name"),
    db.from("competitions").select("id, name").neq("status", "DRAFT").order("created_at", { ascending: false }),
  ]);
  return {
    teams: ((must(teams, "teams") as any[]) ?? []).map((t) => ({ id: t.id, label: t.name })),
    competitions: ((must(comps, "competitions") as any[]) ?? []).map((c) => ({ id: c.id, label: c.name })),
  };
}
