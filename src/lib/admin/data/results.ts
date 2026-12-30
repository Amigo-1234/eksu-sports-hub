import "server-only";
import { laterResult, type FinishedMatch, type PendingResult } from "../results-text";
import { adminDb, must } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

/** Whether the Phase 10 database update is in: late results are quiet and player photos can be stored. */
export async function phase10Ready(): Promise<boolean> {
  const { db } = await adminDb();
  return !(await db.from("player_photos").select("player_id").limit(1)).error;
}

/** Fixtures that should be over and have no result, newest first. */
export async function listPendingResults(): Promise<{ rows: PendingResult[]; truncated: boolean }> {
  const { db } = await adminDb();
  const team = "id, name, short_name, code";
  const rows = must(
    await db
      .from("matches")
      .select(`id, scheduled_at, round_label, competition_id, competition:competitions(short_name), home:teams!matches_home_team_id_fkey(${team}), away:teams!matches_away_team_id_fkey(${team})`)
      .eq("status", "SCHEDULED")
      .lt("scheduled_at", new Date(Date.now() - 3 * 3600_000).toISOString())
      .order("scheduled_at", { ascending: false })
      .limit(201),
    "fixtures without a result",
  ) as any[];
  const ids = [...new Set(rows.map((m) => m.competition_id as string))];
  const done = ids.length
    ? (must(
        await db
          .from("matches")
          .select("competition_id, scheduled_at, home_score, away_score, home:teams!matches_home_team_id_fkey(id, short_name), away:teams!matches_away_team_id_fkey(id, short_name)")
          .eq("status", "FT")
          .in("competition_id", ids)
          .order("scheduled_at", { ascending: false })
          .limit(1000),
        "finished matches",
      ) as any[])
    : [];
  const finished = done.map((m): FinishedMatch => ({ competition: m.competition_id, at: m.scheduled_at, home: m.home, away: m.away, score: `${m.home_score}–${m.away_score}` }));
  return { truncated: rows.length > 200, rows: rows.slice(0, 200).map((m) => ({ played: laterResult({ competition: m.competition_id, at: m.scheduled_at, home: m.home.id, away: m.away.id }, finished), id: m.id, at: m.scheduled_at, competition: m.competition.short_name, round: m.round_label, home: m.home, away: m.away })) };
}
