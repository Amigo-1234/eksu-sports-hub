/**
 * Prediction League V2 — shared types and pure helpers (server + browser).
 * Points are never computed here: they come from the database, which scores
 * every prediction from the verified full-time result.
 */

export interface BoardOpen {
  match_id: string;
  kickoff: string;
  count: number;
  mine: { home: number; away: number } | null;
}
export interface BoardHistory {
  match_id: string;
  kickoff: string;
  state: "open" | "locked" | "settled" | "void";
  home: number;
  away: number;
  final_home: number | null;
  final_away: number | null;
  points: number | null;
}
export interface BoardStats {
  points: number;
  submitted: number;
  upcoming: number;
  settled: number;
  correct: number;
  exact: number;
  streak: number;
  rank: number | null;
  participants: number;
}
export interface PredictBoard {
  server_now: string;
  name: string | null;
  open: BoardOpen[];
  history: BoardHistory[];
  stats: BoardStats | null;
  participants: number;
}

export interface LeagueRow {
  rank: number;
  name: string;
  points: number;
  exact: number;
  correct?: number;
  played: number;
  streak?: number;
  me?: boolean;
}
export interface LeagueBoard {
  period: "week" | "all";
  rows: LeagueRow[];
  me: Omit<LeagueRow, "me"> | null;
  players: number;
}

export type LeagueTab = "vc" | "week" | "all" | "faculty";

/**
 * The VC Cup's advertised opening (EKSU Inter-Faculty Football Championship).
 * Only the opening day is confirmed; individual fixtures come from the
 * database once the organisers enter them.
 */
export const VC_CUP = {
  name: "VC Cup",
  fullName: "EKSU Inter-Faculty Football Championship",
  startsAt: "2026-12-15T10:00:00+01:00",
  venue: "University Field",
  /** Mirrors VC_CUP_KICKOFF.postponed (src/lib/registration/vc-cup.ts). */
  postponed: true as boolean,
} as const;

/** The VC Cup competition among public competitions (by its official names). */
export const isVcCup = (c: { name: string; shortName?: string }) => /inter-?faculty|\bvc\s*cup\b/i.test(`${c.name} ${c.shortName ?? ""}`);

/** Share of settled predictions that earned points, as a whole percentage. */
export const accuracy = (correct: number, settled: number): number | null => (settled > 0 ? Math.round((correct / settled) * 100) : null);

/** "Ada Bola" → "AB"; "ada" → "AD". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const s = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0];
  return s.toUpperCase();
}

/** Stable avatar colour from a name (brand-friendly palette). */
const AVATAR = ["#761530", "#0f766e", "#1d4ed8", "#7c3aed", "#b45309", "#be185d", "#15803d", "#334155"];
export function avatarColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}

/** Outcome label for a settled prediction. */
export function pointsLabel(points: number | null, state: BoardHistory["state"]): { text: string; tone: "exact" | "result" | "miss" | "void" | "pending" } {
  if (state === "void") return { text: "Void", tone: "void" };
  if (points == null) return { text: state === "open" ? "Open" : "Waiting for result", tone: "pending" };
  if (points === 3) return { text: "+3 Exact score", tone: "exact" };
  if (points === 1) return { text: "+1 Right result", tone: "result" };
  return { text: "0 pts", tone: "miss" };
}

export const PREDICTION_RULES: string[] = [
  "Predict the score before kick-off. You can change it until the scheduled kick-off time (our server's clock).",
  "Exact score: 3 points. Right result (win, draw or loss): 1 point. Anything else: 0.",
  "Points are added automatically from the official full-time result.",
  "If a match is postponed, its kick-off moves and so does the deadline. Cancelled or abandoned matches are void: no points, and your streak is not affected.",
  "Knockout matches are scored on the final score. Penalty shoot-outs don't count.",
  "Your streak is how many finished matches in a row you earned points on.",
  "Just for fun: no money, no stakes, no betting.",
];

// ── Phase 2: faculty supporters and polls ─────────────────────────────────
export interface FacultyRow {
  rank: number;
  faculty_id: string;
  name: string;
  code: string;
  supporters: number;
  active: number;
  points: number;
  avg: number;
  accuracy: number | null;
  score: number;
}
export interface FacultyBoard {
  rows: FacultyRow[];
  me: { faculty_id: string; name: string; since: string; can_switch_at: string } | null;
  my_faculty_fans: LeagueRow[];
  faculties: { id: string; name: string; code: string }[];
}
export interface FanPoll {
  id: string;
  question: string;
  status: "OPEN" | "CLOSED";
  competition_id: string | null;
  created_at: string;
  total: number;
  mine: string | null;
  options: { id: string; label: string; votes: number }[];
}

/** Whole-number percentages that add up to 100 (largest remainder). */
export function percentages(votes: number[]): number[] {
  const total = votes.reduce((a, b) => a + b, 0);
  if (!total) return votes.map(() => 0);
  const raw = votes.map((v) => (v * 100) / total);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

export const FACULTY_RULES =
  "Support any faculty: you don't have to be a student there. Your prediction points count for your faculty from the day you join it. You can switch once every 14 days, and points don't move with you. Faculties are ranked by average points per active fan, so bigger faculties don't win just by size.";

// ── Phase 3: badges, rank movement, sharing ───────────────────────────────
/** Facts from the database (service_fan_extras); every badge is derived from official results. */
export interface BadgeFacts {
  submitted: number;
  settled: number;
  correct: number;
  exact: number;
  best_streak: number;
  vc_predictions: number;
  rank_all: number | null;
  champion_of: string[];
}
export interface FanExtras {
  paused: string[];
  badges: BadgeFacts | null;
}
export type BadgeIconKey = "target" | "star" | "ball" | "flame" | "trophy" | "trend" | "crown";

export interface Badge {
  id: string;
  icon: BadgeIconKey;
  name: string;
  how: string;
  earned: boolean;
  /** Progress towards a locked badge, e.g. "2/3". */
  progress?: string;
}

const prog = (n: number, of: number) => `${Math.min(n, of)}/${of}`;

/** The badge shelf, earned first. Pure: the same facts always give the same badges. */
export function badgesFrom(f: BadgeFacts): Badge[] {
  const list: Badge[] = [
    {
      id: "first",
      icon: "target",
      name: "First Prediction",
      how: "Make your first prediction",
      earned: f.submitted >= 1,
    },
    {
      id: "exact",
      icon: "star",
      name: "Perfect Score",
      how: "Call an exact score",
      earned: f.exact >= 1,
    },
    {
      id: "hat-trick",
      icon: "ball",
      name: "Hat-trick",
      how: "Get 3 results right",
      earned: f.correct >= 3,
      progress: prog(f.correct, 3),
    },
    {
      id: "on-fire",
      icon: "flame",
      name: "On Fire",
      how: "Score points on 5 matches in a row",
      earned: f.best_streak >= 5,
      progress: prog(f.best_streak, 5),
    },
    {
      id: "vc-cup",
      icon: "trophy",
      name: "VC Cup Predictor",
      how: "Predict a VC Cup match",
      earned: f.vc_predictions >= 1,
    },
    {
      id: "top-10",
      icon: "trend",
      name: "Top 10",
      how: "Reach the all-time top 10",
      earned: f.rank_all != null && f.rank_all <= 10 && f.correct >= 1,
    },
    {
      id: "champion",
      icon: "crown",
      name: "Champion",
      how: "Finish #1 in a competition's prediction table",
      earned: f.champion_of.length > 0,
    },
  ];
  for (const b of list) if (b.earned) delete b.progress;
  return [...list.filter((b) => b.earned), ...list.filter((b) => !b.earned)];
}

/** Rank movement since the last visit: positive = climbed. */
export function rankMove(
  prev: number | null,
  now: number | null,
): number | null {
  if (prev == null || now == null || prev === now)
    return prev != null && now != null ? 0 : null;
  return prev - now;
}

/** WhatsApp/share text built only from the fan's real stats. */
export function shareText(o: {
  rank: number | null;
  points: number;
  participants: number;
  vc: boolean;
  url: string;
}): string {
  const where = o.vc
    ? "the EKSU VC Cup Prediction Challenge"
    : "the EKSU Sports Hub Prediction League";
  const me = o.rank
    ? `I'm #${o.rank} of ${o.participants} in ${where} with ${o.points} ${o.points === 1 ? "point" : "points"}.`
    : `I'm playing ${where}.`;
  return `${me} Think you can call the scores better? ${o.url}`;
}
