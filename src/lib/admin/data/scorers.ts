import "server-only";
import { openMatches, type OpenMatch, type RawGoal } from "../scorers";
import { adminDb, must } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

const LIMIT = 500;

/** Finished matches with a goal that has no scorer, or a stand-in, and the players who may be chosen. */
export async function listOpenScorers(): Promise<{ matches: OpenMatch[]; truncated: boolean }> {
  const { db } = await adminDb();
  const goals = (embed: string) =>
    db
      .from("match_events")
      .select(`id, match_id, team_id, type, minute, minute_extra, player:players!match_events_player_id_fkey${embed}(display_name, is_placeholder), match:matches!inner(status)`)
      .eq("match.status", "FT")
      .in("type", ["GOAL", "PENALTY_GOAL", "OWN_GOAL"])
      .is("voided_at", null)
      .order("recorded_at", { ascending: false })
      .limit(LIMIT);
  const [none, stand] = await Promise.all([goals("").is("player_id", null), goals("!inner").eq("player.is_placeholder", true)]);
  const rows = [...(must(none, "goals") as any[]), ...(must(stand, "goals") as any[])];
  const raw: RawGoal[] = rows.map((g) => ({ id: g.id, match_id: g.match_id, team_id: g.team_id, type: g.type, minute: g.minute, minute_extra: g.minute_extra, name: g.player?.display_name ?? null }));
  const ids = [...new Set(raw.map((g) => g.match_id))];
  if (!ids.length) return { matches: [], truncated: false };

  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
  const [found, sheets] = await Promise.all([
    Promise.all(chunks.map(async (c) => must(await db.from("matches").select("id, scheduled_at, status_note, home_score, away_score, competition:competitions(short_name, season_id), home:teams!matches_home_team_id_fkey(id, short_name), away:teams!matches_away_team_id_fkey(id, short_name)").in("id", c), "matches") as any[])),
    Promise.all(chunks.map(async (c) => must(await db.from("match_lineups").select("match_id, team_id, lineup_players(player_id, shirt_number, player:players(display_name, is_placeholder))").eq("status", "CONFIRMED").in("match_id", c), "line-ups") as any[])),
  ]);
  const matches = found.flat();
  const teams = [...new Set(matches.flatMap((m) => [m.home.id as string, m.away.id as string]))];
  const parts: string[][] = [];
  for (let i = 0; i < teams.length; i += 40) parts.push(teams.slice(i, i + 40));
  const squads = (await Promise.all(parts.map(async (c) => must(await db.from("squads").select("team_id, season_id, squad_players(player_id, shirt_number, active, player:players(display_name, is_placeholder))").in("team_id", c), "squads") as any[]))).flat();

  const people = (list: any[]) => list.map((p) => ({ player_id: p.player_id, shirt_number: p.shirt_number, name: p.player?.display_name ?? null, placeholder: Boolean(p.player?.is_placeholder) }));
  const sheetOf = new Map(sheets.flat().map((l) => [`${l.match_id}|${l.team_id}`, people(l.lineup_players)]));
  const squadOf = new Map(squads.map((s) => [`${s.season_id}|${s.team_id}`, people(s.squad_players.filter((p: any) => p.active))]));
  const season = new Map(matches.map((m) => [m.id as string, m.competition.season_id as string]));
  return {
    truncated: (none.data?.length ?? 0) === LIMIT || (stand.data?.length ?? 0) === LIMIT,
    matches: openMatches(
      raw,
      matches.map((m) => ({ id: m.id, at: m.scheduled_at, note: m.status_note, competition: m.competition.short_name, home: { id: m.home.id, name: m.home.short_name }, away: { id: m.away.id, name: m.away.short_name }, score: { home: m.home_score, away: m.away_score } })),
      (match, team) => sheetOf.get(`${match}|${team}`),
      (match, team) => squadOf.get(`${season.get(match)}|${team}`),
    ),
  };
}
