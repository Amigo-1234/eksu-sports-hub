import "server-only";
import { matchFactsOf } from "@/lib/ai/match-facts";
import { shortCompetition } from "@/lib/ai/content";
import { adminDb, must } from "@/lib/admin/data/db";
import { brandFor } from "@/lib/competition-brands";
import { crestOf } from "@/lib/crests";
import { getMatch, getTeams, getTopScorers } from "@/lib/data";
import type { MatchDetail, PublicLineupPlayer, Team } from "@/lib/types";
import type { GraphicMatch, GraphicTeam } from "./match-graphic";
import { scorerRecord, tableState, type Arrangement, type GraphicLineup, type GraphicScorers, type GraphicTable, type LineupPlayer, type TableMatch } from "./records";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

/*
 * Records for the Graphics Studio, read fresh, for administrators only. Line-ups
 * come from the public match feed, which contains confirmed team sheets and
 * nothing else: a draft, a screening status or a student detail cannot get here.
 */

const team = (t: Team): GraphicTeam => ({ name: t.name, code: t.code, primary: t.colors.primary, secondary: t.colors.secondary, crest: crestOf(t) ?? null });
const STAMP = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
const stamp = (at: number) => STAMP.format(at).replace(" at ", ", ").replace(/ ?([ap]m)$/i, (_, x: string) => ` ${x.toUpperCase()}`);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const player = (p: PublicLineupPlayer): LineupPlayer => ({
  number: Number.isFinite(p.shirtNumber) && p.shirtNumber > 0 ? p.shirtNumber : null,
  name: p.name?.trim() || null, position: p.position, x: p.x, y: p.y, captain: p.captain, goalkeeper: p.goalkeeper,
});

function lineup(m: MatchDetail, side: "home" | "away", drafts: Set<string>): GraphicLineup {
  const own = side === "home" ? m.homeTeam : m.awayTeam;
  const sheet = m.lineups?.find((l) => l.teamId === own.id && !l.demo && !l.predicted);
  return {
    matchId: m.id, side, facts: matchFactsOf(m, Date.now()), team: team(own), opponent: team(side === "home" ? m.awayTeam : m.homeTeam),
    status: sheet ? "CONFIRMED" : drafts.has(own.id) ? "DRAFT" : "MISSING",
    formation: sheet?.formation ?? null,
    starters: (sheet?.players ?? []).filter((p) => p.role === "STARTER").map(player),
    subs: (sheet?.players ?? []).filter((p) => p.role === "SUBSTITUTE").map(player),
  };
}

export interface MatchRecord {
  match: GraphicMatch;
  home: GraphicLineup;
  away: GraphicLineup;
  /** Shapes an admin may choose for a picture when the team sheet has none. */
  arrangements: Arrangement[];
}

/** One match with its confirmed line-ups. Null: not public, or a demonstration match. */
export async function matchRecord(id: string): Promise<MatchRecord | null> {
  if (!UUID.test(id)) return null;
  const { db } = await adminDb();
  const [m, sheets, shapes] = await Promise.all([
    getMatch(id),
    db.from("match_lineups").select("team_id, status").eq("match_id", id),
    db.from("formations").select("code, slots").eq("active", true).order("sort_order"),
  ]);
  if (!m || m.isDemo) return null;
  const drafts = new Set(((must(sheets, "line-ups") ?? []) as { team_id: string; status: string }[]).filter((l) => l.status !== "CONFIRMED").map((l) => l.team_id));
  const home = lineup(m, "home", drafts);
  const away = lineup(m, "away", drafts);
  return {
    match: { id: m.id, facts: home.facts, home: home.team, away: away.team },
    home, away,
    arrangements: ((shapes.data ?? []) as Arrangement[]).map((a) => ({ code: a.code, slots: a.slots })),
  };
}

export interface CompetitionRecord {
  id: string;
  name: string;
  /** Fans cannot see a draft competition, so nothing is made from it. */
  draft: boolean;
  tables: GraphicTable[];
  scorers: GraphicScorers;
}

/** The official tables and scorer list of a competition. Nothing is ranked here. */
export async function competitionRecord(id: string): Promise<CompetitionRecord | null> {
  if (!UUID.test(id)) return null;
  const { db } = await adminDb();
  const [comp, standings, matches, own, teams, top] = await Promise.all([
    db.from("competitions").select("id, name, status, season:seasons(name), competition_stages(id, name, stage_order, has_table, competition_groups(id, name)), competition_entries(team_id, stage_id, group_id)").eq("id", id).maybeSingle(),
    db.from("standings").select("team_id, group_id, played, wins, draws, losses, goal_difference, points, rank").eq("competition_id", id).order("rank"),
    db.from("matches").select("id, stage_id, group_id, home_team_id, away_team_id, status, status_note, scheduled_at, home_score, away_score").eq("competition_id", id).limit(1000),
    db.from("match_events").select("id, match:matches!inner(competition_id, status)").eq("match.competition_id", id).in("match.status", ["1H", "HT", "2H", "FT"]).eq("type", "OWN_GOAL").is("voided_at", null).limit(1000),
    getTeams(),
    getTopScorers(id),
  ]);
  const c = must(comp, "competition") as any;
  if (!c) return null;
  const byId = new Map(teams.map((t) => [t.id, t]));
  const now = Date.now();
  const brand = brandFor(id);
  const base = { competitionId: id, competition: brand?.media?.label ?? shortCompetition(c.name), season: (c.season?.name as string) ?? "", asOf: stamp(now) };
  const all = must(matches, "matches") as any[];
  const rows = must(standings, "standings") as any[];
  const stages = ((c.competition_stages ?? []) as any[]).filter((s) => s.has_table).sort((a, b) => a.stage_order - b.stage_order);

  const tables = stages.flatMap((s): GraphicTable[] => {
    const groups = ((s.competition_groups ?? []) as { id: string; name: string }[]).slice().sort((a, b) => a.name.localeCompare(b.name));
    const inStage = all.filter((m) => m.stage_id === s.id || (!m.stage_id && stages.length === 1));
    return (groups.length ? groups : [null]).flatMap((g) => {
      const list = rows
        .filter((r) => r.group_id === (g?.id ?? null) && byId.has(r.team_id))
        .map((r) => ({ rank: r.rank, team: { id: r.team_id as string, ...team(byId.get(r.team_id)!) }, played: r.played, won: r.wins, drawn: r.draws, lost: r.losses, goalDifference: r.goal_difference, points: r.points }))
        .sort((a, b) => a.rank - b.rank || a.team.name.localeCompare(b.team.name));
      if (!list.length) return [];
      const own: TableMatch[] = inStage.filter((m) => !g || !m.group_id || m.group_id === g.id).map((m) => ({ home: m.home_team_id, away: m.away_team_id, status: m.status, at: m.scheduled_at }));
      return [{ ...base, stage: s.name as string, group: g?.name ?? null, rows: list, state: tableState(list, own, now, Boolean(brand?.tableNote)) }];
    });
  });

  const counted = all.filter((m) => ["1H", "HT", "2H", "FT"].includes(m.status) && !/^walkover\b/i.test(m.status_note ?? ""));
  const scored = counted.reduce((n, m) => n + m.home_score + m.away_score, 0);
  const official = top.flatMap((r) => (byId.has(r.teamId) ? [{ rank: r.rank, name: r.playerName, goals: r.goals, team: { id: r.teamId, ...team(byId.get(r.teamId)!) } }] : []));
  return { id, name: c.name, draft: c.status === "DRAFT", tables, scorers: { ...base, ...scorerRecord(official, scored, (must(own, "own goals") as any[]).length) } };
}
