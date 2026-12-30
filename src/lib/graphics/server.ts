import "server-only";
import { matchFactsOf } from "@/lib/ai/match-facts";
import { shortCompetition } from "@/lib/ai/content";
import { adminDb, must } from "@/lib/admin/data/db";
import { brandFor } from "@/lib/competition-brands";
import { crestOf } from "@/lib/crests";
import { getMatch, getMatches, getTeams, getTopScorers } from "@/lib/data";
import type { FanGames } from "@/lib/fan/types";
import { dateKey } from "@/lib/format";
import { readNote } from "@/lib/match-note";
import { formatWatDateTime } from "@/lib/admin/time";
import { serviceClient } from "@/lib/registration/server";
import type { MatchDetail, PublicLineupPlayer, Team } from "@/lib/types";
import type { GraphicMatch, GraphicTeam } from "./match-graphic";
import { PERIODS, orderMatches, periodDays, rangeText, type PeriodId, type RoundUp } from "./round-up";
import { scorerRecord, tableState, type Arrangement, type GraphicLineup, type GraphicPotm, type GraphicScorers, type GraphicTable, type LineupPlayer, type TableMatch } from "./records";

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

/** Players with a saved photo and permission; empty before the database update. */
async function photoIds(db: Awaited<ReturnType<typeof adminDb>>["db"]): Promise<Set<string>> {
  const r = await db.from("player_photos").select("player_id").limit(1000);
  return new Set(((r.data ?? []) as { player_id: string }[]).map((x) => x.player_id));
}

const player = (p: PublicLineupPlayer): LineupPlayer => ({
  number: Number.isFinite(p.shirtNumber) && p.shirtNumber > 0 ? p.shirtNumber : null,
  name: p.name?.trim() || null, position: p.position, x: p.x, y: p.y, captain: p.captain, goalkeeper: p.goalkeeper,
});

function lineup(m: MatchDetail, side: "home" | "away", drafts: Set<string>, photos: Map<string, string>): GraphicLineup {
  const own = side === "home" ? m.homeTeam : m.awayTeam;
  const sheet = m.lineups?.find((l) => l.teamId === own.id && !l.demo && !l.predicted);
  return {
    matchId: m.id, side, facts: matchFactsOf(m, Date.now()), team: team(own), opponent: team(side === "home" ? m.awayTeam : m.homeTeam),
    status: sheet ? "CONFIRMED" : drafts.has(own.id) ? "DRAFT" : "MISSING",
    formation: sheet?.formation ?? null,
    starters: (sheet?.players ?? []).filter((p) => p.role === "STARTER").map((p) => ({ ...player(p), photo: photos.get(`${own.id}|${p.shirtNumber}`) ?? null })),
    subs: (sheet?.players ?? []).filter((p) => p.role === "SUBSTITUTE").map(player),
  };
}

export interface MatchRecord {
  match: GraphicMatch;
  home: GraphicLineup;
  away: GraphicLineup;
  potm: GraphicPotm;
  /** Shapes an admin may choose for a picture when the team sheet has none. */
  arrangements: Arrangement[];
}

/** One match with its confirmed line-ups. Null: not public, or a demonstration match. */
export async function matchRecord(id: string): Promise<MatchRecord | null> {
  if (!UUID.test(id)) return null;
  const { db } = await adminDb();
  const [m, sheets, shapes, saved] = await Promise.all([
    getMatch(id),
    db.from("match_lineups").select("team_id, status").eq("match_id", id),
    db.from("formations").select("code, slots").eq("active", true).order("sort_order"),
    photoIds(db),
  ]);
  if (!m || m.isDemo) return null;
  const drafts = new Set(((must(sheets, "line-ups") ?? []) as { team_id: string; status: string }[]).filter((l) => l.status !== "CONFIRMED").map((l) => l.team_id));
  // The public feed has no player ids: a photo is tied to the shirt number on this confirmed sheet.
  const photos = new Map<string, string>();
  if (saved.size) {
    const worn = await db.from("lineup_players").select("player_id, shirt_number, sheet:match_lineups!inner(team_id, match_id, status)").eq("sheet.match_id", id).eq("sheet.status", "CONFIRMED").in("player_id", [...saved]);
    for (const p of (worn.data ?? []) as any[]) photos.set(`${p.sheet.team_id}|${p.shirt_number}`, p.player_id);
  }
  const home = lineup(m, "home", drafts, photos);
  const away = lineup(m, "away", drafts, photos);
  return {
    match: { id: m.id, facts: home.facts, home: home.team, away: away.team },
    home, away,
    potm: { matchId: m.id, facts: home.facts, home: home.team, away: away.team, vote: m.status === "FULL_TIME" ? await fanVote(m, saved) : null },
    arrangements: ((shapes.data ?? []) as Arrangement[]).map((a) => ({ code: a.code, slots: a.slots })),
  };
}

/** The fans' vote, as shown on the public match page. */
async function fanVote(m: MatchDetail, saved: Set<string>): Promise<GraphicPotm["vote"]> {
  const r = await serviceClient()?.rpc("service_fan_games", { p_match_id: m.id, p_token: null });
  const v = r && !r.error ? (r.data as FanGames).potm : null;
  if (!v?.candidates.length) return null;
  const top = Math.max(...v.candidates.map((c) => c.votes));
  const leaders = top > 0 ? v.candidates.filter((c) => c.votes === top) : [];
  return {
    open: v.open, closesAt: formatWatDateTime(v.closes_at), total: v.total,
    leaders: leaders.map((c) => ({ name: c.name, side: c.team_id === m.homeTeamId ? "home" : "away", shirt: c.shirt, votes: c.votes, photo: saved.has(c.id) ? c.id : null })),
  };
}

/** Results or fixtures of a period, from the public match list. */
export async function roundUpRecord(period: PeriodId): Promise<RoundUp> {
  await adminDb();
  const now = Date.now();
  const { from, to } = periodDays(period, now);
  const results = PERIODS[period].kind === "results";
  const lists = await Promise.all([getMatches({ scope: "upcoming", limit: 300 }), ...(results ? [getMatches({ scope: "results", limit: 200 })] : [])]);
  const own = [...new Map(lists.flat().map((m) => [m.id, m])).values()].filter((m) => dateKey(m.kickoffAt) >= from && dateKey(m.kickoffAt) <= to);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
  const wanted = own.filter((m) => (results ? m.status === "FULL_TIME" && m.score : m.status === "SCHEDULED" && Date.parse(m.kickoffAt) > now));
  return {
    period, range: rangeText(from, to), asOf: stamp(now),
    missing: results ? own.filter((m) => m.status === "SCHEDULED" && Date.parse(m.kickoffAt) < now - 3 * 3600_000).map((m) => ({ id: m.id, competitionId: m.competitionId })) : [],
    matches: orderMatches(
      wanted.map((m) => ({
        id: m.id, at: m.kickoffAt, day: day.format(new Date(m.kickoffAt)).replace(",", ""), time: time.format(new Date(m.kickoffAt)),
        competitionId: m.competitionId, competition: brandFor(m.competitionId)?.media?.label ?? shortCompetition(m.competition.name), round: m.round,
        home: team(m.homeTeam), away: team(m.awayTeam), score: results ? m.score : null, walkover: readNote(m.statusNote).walkover,
      })),
    ),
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
  const [comp, standings, matches, own, teams, top, saved] = await Promise.all([
    db.from("competitions").select("id, name, status, season:seasons(name), competition_stages(id, name, stage_order, has_table, competition_groups(id, name)), competition_entries(team_id, stage_id, group_id)").eq("id", id).maybeSingle(),
    db.from("standings").select("team_id, group_id, played, wins, draws, losses, goal_difference, points, rank").eq("competition_id", id).order("rank"),
    db.from("matches").select("id, stage_id, group_id, home_team_id, away_team_id, status, status_note, scheduled_at, home_score, away_score").eq("competition_id", id).limit(1000),
    db.from("match_events").select("id, match:matches!inner(competition_id, status)").eq("match.competition_id", id).in("match.status", ["1H", "HT", "2H", "FT"]).eq("type", "OWN_GOAL").is("voided_at", null).limit(1000),
    getTeams(),
    getTopScorers(id),
    photoIds(db),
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
  const faces = saved.size ? await scorerPhotos(db, id, saved) : new Map<string, string>();
  const official = top.flatMap((r) => (byId.has(r.teamId) ? [{ rank: r.rank, name: r.playerName, goals: r.goals, photo: faces.get(`${r.teamId}|${r.playerName}`) ?? null, team: { id: r.teamId, ...team(byId.get(r.teamId)!) } }] : []));
  return { id, name: c.name, draft: c.status === "DRAFT", tables, scorers: { ...base, ...scorerRecord(official, scored, (must(own, "own goals") as any[]).length) } };
}

/** The scorer list has names, not ids. A photo is used only when one single scorer has that name in that team. */
async function scorerPhotos(db: Awaited<ReturnType<typeof adminDb>>["db"], id: string, saved: Set<string>): Promise<Map<string, string>> {
  const r = await db.from("match_events").select("team_id, player_id, player:players!match_events_player_id_fkey(display_name), match:matches!inner(competition_id)").eq("match.competition_id", id).in("type", ["GOAL", "PENALTY_GOAL"]).not("player_id", "is", null).limit(1000);
  const rows = (r.data ?? []) as any[];
  if (rows.length === 1000) return new Map();
  const ids = new Map<string, Set<string>>();
  for (const e of rows) ids.set(`${e.team_id}|${e.player?.display_name}`, (ids.get(`${e.team_id}|${e.player?.display_name}`) ?? new Set()).add(e.player_id));
  return new Map([...ids].flatMap(([k, v]) => (v.size === 1 && saved.has([...v][0]) ? [[k, [...v][0]] as const] : [])));
}
