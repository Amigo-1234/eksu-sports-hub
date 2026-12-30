import "server-only";
import { STORIES } from "@/lib/news/stories";
import { venueConfirmed } from "../matchday";
import { isPlaceholderName } from "@/lib/graphics/records";
import type { RecordMatch } from "../record-issues";
import { adminDb, must } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

const LIMIT = 400;

/** One match with the same checks, for its own page. */
export const getRecordMatch = async (id: string): Promise<RecordMatch | null> => (await listRecordMatches({ days: 0, id })).matches[0] ?? null;

/** Matches in a period with what the record checks need. Runs only when an admin opens the page. */
export async function listRecordMatches(f: { days: number; competition?: string; team?: string; id?: string }): Promise<{ matches: RecordMatch[]; truncated: boolean }> {
  const { db } = await adminDb();
  const now = Date.now();
  let q = db
    .from("matches")
    .select("id, status, status_note, scheduled_at, round_label, home_score, away_score, home_team_id, away_team_id, competition:competitions(short_name), home:teams!matches_home_team_id_fkey(short_name), away:teams!matches_away_team_id_fkey(short_name), venue:venues(name)")
    .order("scheduled_at", { ascending: false })
    .limit(LIMIT + 1);
  if (f.id) q = q.eq("id", f.id);
  else q = q.gte("scheduled_at", new Date(now - f.days * 864e5).toISOString()).lte("scheduled_at", new Date(now + 14 * 864e5).toISOString());
  if (f.competition) q = q.eq("competition_id", f.competition);
  if (f.team) q = q.or(`home_team_id.eq.${f.team},away_team_id.eq.${f.team}`);
  const found = must(await q, "match records") as any[];
  const rows = found.slice(0, LIMIT);

  const chunks: string[][] = [];
  const finished = rows.filter((m) => m.status === "FT").map((m) => m.id as string);
  for (let i = 0; i < finished.length; i += 50) chunks.push(finished.slice(i, i + 50));
  // A postponed or abandoned match is settled when the same two teams have another fixture or result from that day on.
  const stopped = rows.filter((m) => m.status === "POSTPONED" || m.status === "ABANDONED").slice(0, 40);
  const later = Promise.all(
    stopped.map(async (m) => {
      const again = must(
        await db
          .from("matches")
          .select("id")
          .or(`and(home_team_id.eq.${m.home_team_id},away_team_id.eq.${m.away_team_id}),and(home_team_id.eq.${m.away_team_id},away_team_id.eq.${m.home_team_id})`)
          .neq("id", m.id)
          .not("status", "in", "(POSTPONED,ABANDONED,CANCELLED)")
          .gte("scheduled_at", new Date(Date.parse(m.scheduled_at) - 864e5).toISOString())
          .limit(1),
        "replacement fixtures",
      ) as any[];
      return again.length ? (m.id as string) : null;
    }),
  );
  const [goals, lineups, posts, overrides, replaced] = await Promise.all([
    Promise.all(chunks.map(async (ids) => must(await db.from("match_events").select("match_id, type, team_id, player_id, player:players!match_events_player_id_fkey(display_name, is_placeholder)").in("match_id", ids).in("type", ["GOAL", "PENALTY_GOAL", "OWN_GOAL"]).is("voided_at", null).limit(1000), "goals") as any[])),
    Promise.all(chunks.map(async (ids) => must(await db.from("match_lineups").select("match_id, team_id").in("match_id", ids).eq("status", "CONFIRMED"), "line-ups") as any[])),
    Promise.all(chunks.map(async (ids) => must(await db.from("news_posts").select("match_id, status").in("match_id", ids).in("status", ["DRAFT", "PUBLISHED"]), "reports") as any[])),
    // The override itself is not readable in bulk; the audit trail records it.
    Promise.all(chunks.map(async (ids) => must(await db.from("audit_log").select("match_id, action, created_at").in("match_id", ids).in("action", ["LINEUP_REQUIREMENT_OVERRIDDEN", "LINEUP_OVERRIDE_CLEARED"]).order("created_at"), "line-up overrides") as any[])),
    later,
  ]);
  const overridden = new Map<string, boolean>(overrides.flat().map((a) => [a.match_id as string, a.action === "LINEUP_REQUIREMENT_OVERRIDDEN"]));
  const settled = new Set(replaced);
  const goalsOf = new Map<string, any[]>();
  for (const g of goals.flat()) goalsOf.set(g.match_id, [...(goalsOf.get(g.match_id) ?? []), g]);
  const confirmed = new Set(lineups.flat().map((l) => `${l.match_id}:${l.team_id}`));
  const drafted = new Set(posts.flat().map((p) => p.match_id as string));
  const published = new Set([...posts.flat().filter((p) => p.status === "PUBLISHED").map((p) => p.match_id as string), ...STORIES.flatMap((s) => (s.published && s.matchId ? [s.matchId] : []))]);

  return {
    truncated: found.length > LIMIT,
    matches: rows.map((m) => ({
      id: m.id,
      label: `${m.home.short_name} v ${m.away.short_name}`,
      home: m.home.short_name,
      away: m.away.short_name,
      competition: m.competition.short_name,
      at: m.scheduled_at,
      status: m.status,
      statusNote: m.status_note,
      score: { home: m.home_score, away: m.away_score },
      // An own goal is kept under the scorer's own team and counts for the other.
      goals: (goalsOf.get(m.id) ?? []).map((g) => ({ side: (g.team_id === m.home_team_id) !== (g.type === "OWN_GOAL") ? "home" : "away", scorer: g.player_id === null ? "NONE" : g.player?.is_placeholder || isPlaceholderName(g.player?.display_name ?? null) ? "PLACEHOLDER" : "NAMED" })),
      lineups: { home: confirmed.has(`${m.id}:${m.home_team_id}`), away: confirmed.has(`${m.id}:${m.away_team_id}`) },
      override: overridden.get(m.id) ?? false,
      replaced: settled.has(m.id),
      venueConfirmed: venueConfirmed(m.venue?.name ?? ""),
      round: m.round_label,
      report: published.has(m.id) ? "PUBLISHED" : drafted.has(m.id) ? "DRAFT" : null,
    })),
  };
}
