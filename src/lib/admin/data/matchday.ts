import "server-only";
import { dateKey } from "@/lib/format";
import { isProvisionalName } from "@/lib/lineup";
import { STORIES } from "@/lib/news/stories";
import { type LineupState, type MatchFacts } from "../matchday";
import type { MatchRow } from "../types";
import { adminDb, must } from "./db";
import { getMatchRow, inspectMatch, listMatches, type MatchInspection, type TeamLineupSummary } from "./matches";
import { getFeaturedSetting } from "./site";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

export interface PickerRow {
  row: MatchRow;
  /** Required pre-match items done (operator, both line-ups); null when not scheduled or unknown. */
  ready: { done: number; total: number } | null;
}

/**
 * Matches for the control-centre picker: two days back (results to verify)
 * to seven days ahead. One fixtures read plus one readiness RPC; no polling.
 */
export async function listPickerMatches(): Promise<PickerRow[]> {
  const { db } = await adminDb();
  const now = Date.now();
  const [list, checks] = await Promise.all([
    listMatches({ from: dateKey(now - 2 * 864e5), to: dateKey(now + 7 * 864e5) }, 300),
    db.rpc("admin_dashboard_checks"),
  ]);
  const info = new Map<string, { home_lineup: boolean; away_lineup: boolean }>(
    (((checks.data as any)?.readiness ?? []) as any[]).map((x) => [x.id, x]),
  );
  return list.rows.map((row) => {
    const x = info.get(row.id);
    if (row.status !== "SCHEDULED" || !x) return { row, ready: null };
    const done = [row.assignments.some((a) => a.role === "PRIMARY"), x.home_lineup, x.away_lineup].filter(Boolean).length;
    return { row, ready: { done, total: 3 } };
  });
}

function lineupState(l: TeamLineupSummary | null): LineupState {
  return !l ? "NONE" : l.status === "CONFIRMED" ? "CONFIRMED" : "DRAFT";
}

const GOALS = new Set(["GOAL", "PENALTY_GOAL", "OWN_GOAL"]);

export interface MatchdayDetail {
  row: NonNullable<Awaited<ReturnType<typeof getMatchRow>>>;
  detail: MatchInspection;
  facts: MatchFacts;
  featuredReady: boolean;
}

export async function getMatchdayDetail(id: string): Promise<MatchdayDetail | null> {
  const row = await getMatchRow(id);
  if (!row) return null;
  const { db } = await adminDb();
  const [detail, featured, posts] = await Promise.all([
    inspectMatch(id),
    getFeaturedSetting(),
    db.from("news_posts").select("id, status, kind").eq("match_id", id).order("updated_at", { ascending: false }),
  ]);
  const m = detail.state.match;
  const primary = detail.assignments.find((a) => a.active && a.role === "PRIMARY");
  const backup = detail.assignments.find((a) => a.active && a.role === "BACKUP");
  const cms = ((must(posts, "news") as { id: string; status: string }[]) ?? [])[0];
  const story = STORIES.find((s) => s.published && s.matchId === id && s.category === "MATCH_REPORT");
  const report = story
    ? { href: `/news/${story.id}`, published: true }
    : cms
      ? { href: `/admin/news/${cms.id}`, published: cms.status === "PUBLISHED" }
      : null;
  const provisional = (l: TeamLineupSummary | null) => (l?.players ?? []).filter((p) => isProvisionalName(p.name)).length;
  const officials = ((m as { officials?: unknown[] }).officials ?? []).length;

  const facts: MatchFacts = {
    id,
    status: m.status,
    scheduledAt: row.scheduled_at,
    venueName: row.venue?.short_name ?? null,
    primary: primary?.display_name ?? null,
    backup: backup?.display_name ?? null,
    prepDone: !!primary?.prep_completed_at,
    home: { name: row.home.short_name, lineup: lineupState(detail.lineups.home), provisional: provisional(detail.lineups.home) },
    away: { name: row.away.short_name, lineup: lineupState(detail.lineups.away), provisional: provisional(detail.lineups.away) },
    override: !!detail.match.lineup_override_reason,
    officials,
    events: detail.state.events.filter((e) => !e.voided_at).length,
    unnamedGoals: detail.state.events.filter((e) => !e.voided_at && GOALS.has(e.type) && !e.player_id).length,
    report,
    featured: featured.featured?.matchId === id,
  };
  return { row, detail, facts, featuredReady: featured.ready };
}
