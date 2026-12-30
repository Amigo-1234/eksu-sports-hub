import "server-only";
import type { BookedMatch, BreakMatch } from "../league-break";
import { adminDb, must } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

const LIMIT = 300;

/** A competition's unplayed matches, and every scheduled match from now on to check new dates against. */
export async function getLeagueBreak(competitionId: string): Promise<{ rows: BreakMatch[]; booked: BookedMatch[]; truncated: boolean }> {
  const { db } = await adminDb();
  const cols = "id, status, status_note, scheduled_at, round_label, venue_id, home:teams!matches_home_team_id_fkey(id, short_name), away:teams!matches_away_team_id_fkey(id, short_name)";
  const [own, all] = await Promise.all([
    db.from("matches").select(cols).eq("competition_id", competitionId).in("status", ["SCHEDULED", "POSTPONED"]).order("scheduled_at").order("id").limit(LIMIT + 1),
    db.from("matches").select(cols).eq("status", "SCHEDULED").gte("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(1000),
  ]);
  const rows = must(own, "unplayed matches") as any[];
  return {
    truncated: rows.length > LIMIT,
    rows: rows.slice(0, LIMIT).map((m) => ({ id: m.id, at: m.scheduled_at, status: m.status, round: m.round_label, home: { id: m.home.id, name: m.home.short_name }, away: { id: m.away.id, name: m.away.short_name }, venueId: m.venue_id, note: m.status_note })),
    booked: (must(all, "scheduled matches") as any[]).map((m) => ({ id: m.id, at: m.scheduled_at, label: `${m.home.short_name} v ${m.away.short_name}`, teams: [m.home.id, m.away.id], venueId: m.venue_id })),
  };
}
