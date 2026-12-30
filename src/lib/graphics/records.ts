/**
 * Line-up, league table and top-scorer graphics: what the record allows, tactical
 * placement, ties and completeness. Pure, unit-tested (tests/graphics-records.test.ts).
 *
 * Nothing here ranks teams or players: positions and tie-breaks come from the
 * official table and scorer list. Line-ups come only from confirmed team sheets.
 */
import { shortCompetition, type MatchFacts } from "../ai/content.ts";
import type { GraphicTeam } from "./match-graphic.ts";

/** A stand-in name made for teams without registered players ("F8 Player 1", "EKSUTH FC Player"). */
export const isPlaceholderName = (name: string | null) => Boolean(name && /\bPlayer(?:\s+\d{1,2})?$/i.test(name.trim()));

/* --------------------------------- line-up --------------------------------- */

export interface LineupPlayer {
  number: number | null;
  name: string | null;
  position: string | null;
  /** 0–100, attacking upwards; null when the sheet has no position. */
  x: number | null;
  y: number | null;
  captain: boolean;
  goalkeeper: boolean;
  /** Player id when a photo with permission is saved. */
  photo?: string | null;
}
export interface GraphicLineup {
  matchId: string;
  side: "home" | "away";
  /** Players are present only when CONFIRMED (that is also when fans can see them). */
  status: "CONFIRMED" | "DRAFT" | "MISSING";
  facts: MatchFacts;
  team: GraphicTeam;
  opponent: GraphicTeam;
  formation: string | null;
  starters: LineupPlayer[];
  subs: LineupPlayer[];
}
export interface Arrangement {
  code: string;
  slots: { x: number; y: number; position: string }[];
}

export const LINEUP_TEMPLATES = {
  formation: { label: "Formation", hint: "Players on the pitch" },
  list: { label: "Starting list", hint: "Numbers and names, easy to read" },
  premium: { label: "Premium", hint: "For big matches" },
} as const;
export type LineupTemplateId = keyof typeof LINEUP_TEMPLATES;

const WORDS: Record<number, string> = { 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten" };
export const startingTitle = (n: number) => (n === 11 ? "Starting XI" : `Starting ${WORDS[n] ?? n}`);

/** The name to print; a stand-in or missing name becomes the shirt number. */
export const playerText = (p: LineupPlayer) => (p.name && !isPlaceholderName(p.name) ? p.name : p.number ? `No. ${p.number}` : "Not named");

/** Why no line-up graphic can be made, or null. */
export function lineupBlock(l: GraphicLineup): { why: string; href: string; action: string } | null {
  const sheet = `/admin/matches/${l.matchId}/lineup/${l.side}`;
  if (l.facts.status === "POSTPONED" || l.facts.status === "CANCELLED") return { why: `This match is ${l.facts.status.toLowerCase()}, so there is no line-up to announce.`, href: `/admin/matches/${l.matchId}`, action: "Open the match" };
  if (l.facts.walkover) return { why: "This result was awarded without playing, so there is no line-up.", href: `/admin/matches/${l.matchId}`, action: "Open the match" };
  if (l.status === "DRAFT") return { why: `The ${l.team.name} line-up is still a draft. Confirm it first: fans cannot see it yet, and it may change.`, href: sheet, action: "Check and confirm" };
  if (l.status === "MISSING" || !l.starters.length) return { why: `No line-up is recorded for ${l.team.name}.`, href: sheet, action: "Prepare line-up" };
  if (l.starters.every((p) => !p.name || isPlaceholderName(p.name))) return { why: `The ${l.team.name} line-up has stand-in names only (such as “Player 1”). Add the real players first.`, href: sheet, action: "Add players" };
  return null;
}

/** What to check before sharing. */
export function lineupNotes(l: GraphicLineup): { text: string; fix: string | null }[] {
  const fix = `/admin/matches/${l.matchId}/lineup/${l.side}`;
  const out: { text: string; fix: string | null }[] = [];
  const count = (n: number, w: string) => `${n} player${n === 1 ? " has" : "s have"} ${w}`;
  const unnamed = l.starters.filter((p) => !p.name || isPlaceholderName(p.name)).length;
  if (unnamed) out.push({ text: `${count(unnamed, "no real name")}, so the shirt number is shown.`, fix });
  const bare = l.starters.filter((p) => !p.number).length;
  if (bare) out.push({ text: `${count(bare, "no shirt number")}.`, fix });
  const size = l.formation && /^\d(?:-\d)+$/.test(l.formation) ? l.formation.split("-").reduce((n, d) => n + Number(d), 1) : 11;
  if (l.starters.length < size && l.starters.length !== 6) out.push({ text: `Only ${l.starters.length} of ${size} starters are recorded.`, fix });
  return out;
}

export type Line = "GK" | "DF" | "MF" | "FW";
export const LINE_LABEL: Record<Line, string> = { GK: "Goalkeeper", DF: "Defenders", MF: "Midfielders", FW: "Forwards" };

export function lineOf(p: Pick<LineupPlayer, "position" | "goalkeeper">): Line | null {
  const c = (p.position ?? "").toUpperCase();
  if (p.goalkeeper || c === "GK") return "GK";
  if (c === "DF" || c === "SW" || /B$/.test(c)) return "DF";
  if (/M$|^MF$/.test(c)) return "MF";
  if (/W$|^(?:ST|CF|SS|FW)$/.test(c)) return "FW";
  return null;
}

/** Starters by line, or null when any position is unknown (then one plain list is honest). */
export function lineupGroups(starters: LineupPlayer[]): { line: Line; players: LineupPlayer[] }[] | null {
  if (starters.some((p) => !lineOf(p))) return null;
  const order: Line[] = ["GK", "DF", "MF", "FW"];
  return order.flatMap((line) => {
    const players = starters.filter((p) => lineOf(p) === line);
    return players.length ? [{ line, players }] : [];
  });
}

export const arrangementsFor = (l: GraphicLineup, all: Arrangement[]) => all.filter((a) => a.slots.length === l.starters.length);
export const hasPositions = (l: GraphicLineup) => l.starters.every((p) => p.x !== null && p.y !== null);

/**
 * Where each starter stands. The recorded places are used as they are, custom
 * shapes included. Without them the admin may pick an arrangement for the
 * picture only: goalkeeper first, then line by line. Nothing is saved.
 */
export function placeStarters(l: GraphicLineup, arrangement?: Arrangement | null): { player: LineupPlayer; x: number; y: number; width: number }[] | null {
  let spots: { player: LineupPlayer; x: number; y: number }[];
  if (hasPositions(l)) spots = l.starters.map((player) => ({ player, x: player.x!, y: player.y! }));
  else {
    if (!arrangement || arrangement.slots.length !== l.starters.length) return null;
    const depth: Record<Line, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };
    const byLine = (a: { position: string | null; goalkeeper: boolean }) => depth[lineOf(a) ?? "MF"];
    const players = l.starters.map((p, i) => ({ p, i })).sort((a, b) => byLine(a.p) - byLine(b.p) || a.i - b.i);
    const slots = arrangement.slots.map((s) => ({ ...s, goalkeeper: s.position === "GK" })).sort((a, b) => byLine(a) - byLine(b) || b.y - a.y || a.x - b.x);
    spots = players.map(({ p }, i) => ({ player: p, x: slots[i].x, y: slots[i].y }));
  }
  // Room for each name, in % of the pitch width: up to the nearest team-mate on about the same height, and the edge.
  return spots.map((s, i) => {
    const near = spots.filter((o, j) => j !== i && Math.abs(o.y - s.y) < 9).map((o) => Math.abs(o.x - s.x));
    return { ...s, width: Math.max(13, Math.min(30, ...near.map((d) => d - 1), 2 * Math.min(s.x, 100 - s.x) + 6)) };
  });
}

/* ---------------------------------- table ---------------------------------- */

export interface TableRow {
  rank: number;
  team: GraphicTeam & { id: string };
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalDifference: number;
  points: number;
}
export interface GraphicTable {
  competitionId: string;
  competition: string;
  season: string;
  stage: string;
  group: string | null;
  rows: TableRow[];
  /** "30 December 2026, 11:20 AM": when the table was read. */
  asOf: string;
  state: TableState;
}
export interface TableState {
  phase: "NOT_STARTED" | "PROVISIONAL" | "FINAL";
  /** Printed on the picture. */
  label: string;
  /** For the admin only. */
  notes: string[];
}

export const TABLE_TEMPLATES = {
  compact: { label: "Compact", hint: "Played, goal difference and points: large and quick to read" },
  full: { label: "Full table", hint: "Every column" },
} as const;
export type TableTemplateId = keyof typeof TABLE_TEMPLATES;

export interface TableMatch {
  home: string;
  away: string;
  status: string;
  at: string;
}

/** Whether the table is final, from the matches of the same group or stage. */
export function tableState(rows: Pick<TableRow, "team" | "played">[], matches: TableMatch[], now: number, rulesPending = false): TableState {
  const ids = new Set(rows.map((r) => r.team.id));
  const own = matches.filter((m) => ids.has(m.home) && ids.has(m.away));
  const finished = own.filter((m) => m.status === "FT").length;
  const live = own.filter((m) => m.status === "1H" || m.status === "HT" || m.status === "2H").length;
  const late = own.filter((m) => m.status === "SCHEDULED" && now - Date.parse(m.at) > 3 * 3600_000).length;
  const ahead = own.filter((m) => m.status === "POSTPONED" || (m.status === "SCHEDULED" && now - Date.parse(m.at) <= 3 * 3600_000)).length;
  const notes: string[] = [];
  const counted = rows.reduce((n, r) => n + r.played, 0) / 2;
  if (counted !== finished) notes.push(`The table counts ${counted} match${counted === 1 ? "" : "es"}, but ${finished} of these teams' matches in this stage are finished. Recompute the standings and check before sharing.`);
  if (late) notes.push(`${late} match${late === 1 ? " was" : "es were"} due but ${late === 1 ? "has" : "have"} no result, so the table may be out of date.`);
  if (live) notes.push(`${live} match${live === 1 ? " is" : "es are"} being played and not counted yet.`);
  if (rulesPending) notes.push("The organisers have not confirmed the tie-break and qualification rules.");
  const everyoneMet = finished >= (rows.length * (rows.length - 1)) / 2;
  if (!finished) return { phase: "NOT_STARTED", label: "Before the first match", notes };
  if (!late && !ahead && !live && everyoneMet && !rulesPending && !notes.length) return { phase: "FINAL", label: "Final table", notes };
  return { phase: "PROVISIONAL", label: late ? `Provisional · ${late} result${late === 1 ? "" : "s"} missing` : "Provisional table", notes };
}

/** "3" or "=3" when the official ranking has teams or players level. */
export const rankText = (rank: number, all: { rank: number }[]) => (all.filter((r) => r.rank === rank).length > 1 ? `=${rank}` : `${rank}`);
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/* --------------------------------- scorers --------------------------------- */

export interface ScorerRow {
  rank: number;
  name: string;
  team: GraphicTeam & { id: string };
  goals: number;
  /** Player id when a photo with permission is saved. */
  photo?: string | null;
}
export interface GraphicScorers {
  competitionId: string;
  competition: string;
  season: string;
  rows: ScorerRow[];
  /** Goals in the scores that no named player is credited with (own goals apart). */
  unnamed: number;
  asOf: string;
}
export const SCORER_TEMPLATES = {
  board: { label: "Leaderboard", hint: "A clear list with crests" },
  spotlight: { label: "Premium", hint: "The leader large, the others below" },
} as const;
export type ScorerTemplateId = keyof typeof SCORER_TEMPLATES;
export const SCORER_COUNTS = [3, 5, 8, 10] as const;

/** Official rows with stand-in names taken out, and how many goals have no named scorer. */
export function scorerRecord(rows: (Omit<ScorerRow, "name"> & { name: string | null })[], scored: number, ownGoals: number): { rows: ScorerRow[]; unnamed: number } {
  const named = rows.filter((r): r is ScorerRow => Boolean(r.name) && !isPlaceholderName(r.name));
  return { rows: named, unnamed: Math.max(0, scored - ownGoals - named.reduce((n, r) => n + r.goals, 0)) };
}

/** The first `n` players. A tie cut by the limit is said, never hidden. */
export function sliceScorers(rows: ScorerRow[], n: number): { shown: ScorerRow[]; more: string | null } {
  const shown = rows.slice(0, n);
  const last = shown[shown.length - 1];
  const level = last ? rows.slice(n).filter((r) => r.rank === last.rank).length : 0;
  return { shown, more: level ? `${level} more player${level === 1 ? "" : "s"} level on ${last.goals} goal${last.goals === 1 ? "" : "s"}` : null };
}
export const goalsText = (n: number) => `${n} goal${n === 1 ? "" : "s"}`;
export const completenessText = (unnamed: number) => (unnamed ? `${goalsText(unnamed)} in this competition ${unnamed === 1 ? "has" : "have"} no named scorer` : null);
export const photoKey = (team: string, name: string) => `${team}|${name}`;

export const competitionTitle = shortCompetition;

/** What a picture shows: if this changes, the preview is out of date. The reading time does not count. */
export const contentKey = (x: object) => JSON.stringify({ ...x, asOf: "" });

/* ---------------------------- player of the match ---------------------------- */

/** The fans' vote on the site. Nobody else's choice is recorded, so nothing else is claimed. */
export interface GraphicPotm {
  matchId: string;
  facts: MatchFacts;
  home: GraphicTeam;
  away: GraphicTeam;
  /** Null: no vote for this match (not finished, or no players recorded). */
  vote: {
    open: boolean;
    closesAt: string;
    total: number;
    /** Everyone level at the top; empty without votes. */
    leaders: { name: string; side: "home" | "away"; shirt: number | null; votes: number; photo: string | null }[];
  } | null;
}
export const POTM_TITLE = "Fans' player of the match";
export const FEW_VOTES = 10;

/** Why no player-of-the-match graphic can be made, or null. */
export function potmBlock(p: GraphicPotm): { why: string; href: string; action: string } | null {
  const page = { href: `/admin/matches/${p.matchId}`, action: "Open the match" };
  const v = p.vote;
  if (p.facts.status !== "FULL_TIME") return { why: "Fans vote after full time, so there is no winner yet.", ...page };
  if (p.facts.walkover) return { why: "This result was awarded without playing.", ...page };
  if (!v) return { why: "No fan vote is recorded for this match.", ...page };
  if (v.open) return { why: `Fans can still vote, until ${v.closesAt}. The leader may change.`, href: `/matches/${p.matchId}`, action: "See the vote" };
  if (!v.leaders.length) return { why: "No fan voted for a player in this match.", ...page };
  if (v.leaders.length > 1) return { why: `The vote ended level between ${v.leaders.map((l) => l.name).join(" and ")}, so there is no single winner.`, ...page };
  if (isPlaceholderName(v.leaders[0].name) || /^No\. \d+$/.test(v.leaders[0].name)) return { why: "The winner has no real name in the line-up. Add the player's name first.", href: `/admin/matches/${p.matchId}/lineup/${v.leaders[0].side}`, action: "Name the player" };
  return null;
}
export const votesText = (n: number) => `${n} vote${n === 1 ? "" : "s"}`;
export const share = (votes: number, total: number) => (total ? Math.round((votes / total) * 100) : 0);
/** The winner's own goals in the official record. */
export const potmGoals = (p: GraphicPotm) => {
  const w = p.vote?.leaders[0];
  return w ? p.facts.goals.filter((g) => !g.own && g.player === w.name && g.team === p.facts[w.side]).length : 0;
};
