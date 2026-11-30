/**
 * Supabase row / RPC payload → public UI types. Pure and shared by the server
 * data source and the browser realtime layer.
 */
import type { ID, MatchEvent, MatchEventType, MatchOfficial, MatchStats, MatchStatus, PublicClock, PublicLineup, TeamMatchStats } from "../../types";
import { parseSpecialRules } from "../../rules/special.ts";

/* eslint-disable @typescript-eslint/no-explicit-any -- RPC payloads are mapped explicitly below. */

const STATUS: Record<string, MatchStatus> = {
  SCHEDULED: "SCHEDULED",
  "1H": "LIVE_FIRST_HALF",
  HT: "HALF_TIME",
  "2H": "LIVE_SECOND_HALF",
  FT: "FULL_TIME",
  POSTPONED: "POSTPONED",
  CANCELLED: "CANCELLED",
  ABANDONED: "ABANDONED",
};
export const toPublicStatus = (s: string): MatchStatus => STATUS[s] ?? "SCHEDULED";

const EVENT: Record<string, MatchEventType> = {
  GOAL: "GOAL",
  PENALTY_GOAL: "PENALTY_GOAL",
  OWN_GOAL: "OWN_GOAL",
  PENALTY_MISS: "PENALTY_MISS",
  YELLOW_CARD: "YELLOW_CARD",
  PENALTY_AWARDED: "PENALTY_AWARDED",
  PENALTY_SAVED: "PENALTY_SAVED",
  SECOND_YELLOW: "SECOND_YELLOW",
  RED_CARD: "RED_CARD",
  SUBSTITUTION: "SUBSTITUTION",
  SUSPENSION_RETURN: "SUSPENSION_RETURN",
  EXCLUSION: "EXCLUSION",
  INJURY: "INJURY",
};

/** Public clock fields → UI clock (the same maths as the operator console). */
export function toPublicClock(m: any): PublicClock | null {
  if (m.current_period == null) return null;
  return {
    period: m.current_period,
    periodStartedAt: m.period_started_at,
    periodEndedAt: m.period_ended_at,
    periodOffsetSeconds: m.period_offset_seconds ?? 0,
    clockRunning: Boolean(m.clock_running),
    pausedAt: m.paused_at,
    accumulatedPauseSeconds: Number(m.accumulated_pause_seconds ?? 0),
    stoppageSeconds: m.stoppage_seconds ?? 0,
    ...(m.half_seconds ? { halfSeconds: m.half_seconds } : {}),
    ...(m.et_half_seconds ? { etHalfSeconds: m.et_half_seconds } : {}),
    ...(parseSpecialRules(m.special_rules) ? { rules: parseSpecialRules(m.special_rules)! } : {}),
    ...(m.active_base_seconds != null ? { activeBaseSeconds: Number(m.active_base_seconds) } : {}),
  };
}

/** Feed event (public_match_feed) → UI event. Voided events are dropped by callers. */
export function toEvent(e: any, matchId: ID): MatchEvent {
  const type = EVENT[e.type] ?? "GOAL";
  return {
    id: e.id,
    matchId,
    type,
    teamId: e.team_id,
    minute: e.minute,
    addedTime: e.minute_extra || undefined,
    player: { shirtNumber: e.shirt_number ?? null, name: e.player_name ?? undefined },
    ...(type === "SUBSTITUTION"
      ? { playerIn: { shirtNumber: e.related_shirt_number ?? null, name: e.related_player_name ?? undefined } }
      : type === "GOAL" && (e.related_shirt_number != null || e.related_player_name)
        ? { assist: { shirtNumber: e.related_shirt_number ?? null, name: e.related_player_name ?? undefined } }
        : {}),
    seq: Number(e.seq),
    ...(e.period ? { period: Number(e.period) } : {}),
  };
}


/** Chronological order for the timeline (admin-added events can arrive late). */
export function sortEvents(events: MatchEvent[]): MatchEvent[] {
  return [...events].sort(
    (a, b) => a.minute - b.minute || (a.addedTime ?? 0) - (b.addedTime ?? 0) || (a.seq ?? 0) - (b.seq ?? 0),
  );
}

const num = (v: any): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

/** Feed line-ups (public_match_feed.lineups) → UI line-ups. Only public-safe fields exist in the payload. */
export function toLineups(raw: any): PublicLineup[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((l: any) => ({
    teamId: l.team_id,
    formation: l.formation ?? null,
    ...(l.demo ? { demo: true } : {}),
    players: (Array.isArray(l.players) ? l.players : []).map((p: any) => ({
      shirtNumber: Number(p.shirt_number),
      name: p.name ?? null,
      role: p.role === "STARTER" ? "STARTER" : "SUBSTITUTE",
      position: p.position ?? null,
      x: num(p.x),
      y: num(p.y),
      captain: !!p.captain,
      goalkeeper: !!p.goalkeeper,
      onField: !!p.on_field,
      subbedOn: !!p.subbed_on,
      subbedOff: !!p.subbed_off,
      onMinute: num(p.on_minute),
      onExtra: num(p.on_extra),
      offMinute: num(p.off_minute),
      offExtra: num(p.off_extra),
      sentOff: !!p.sent_off,
      booked: !!p.booked,
      goals: Number(p.goals ?? 0),
      ...(p.suspended ? { suspended: true, suspensionEndsActive: num(p.suspension_ends_active) } : {}),
      ...(p.excluded ? { excluded: true } : {}),
      ...(p.entries != null ? { entries: Number(p.entries), exits: Number(p.exits ?? 0), redCards: Number(p.red_cards ?? 0) } : {}),
    })),
  }));
}

/** Feed stats (DEMO SHOWCASE matches only) → UI stats; null when absent or incomplete. */
const statNum = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Feed statistics → public stats. Official (operator-recorded) stats arrive
 * keyed by team id; anything not recorded stays null. Demo showcase stats keep
 * their old shape. Cards are filled in from events by the panel.
 */
export function toStats(raw: any, homeTeamId?: string, awayTeamId?: string): MatchStats | null {
  if (raw?.official && raw.teams && homeTeamId && awayTeamId) {
    const team = (s: any): TeamMatchStats => {
      const on = statNum(s?.shots_on), off = statNum(s?.shots_off), blocked = statNum(s?.shots_blocked);
      return {
        possession: null,
        shots: on === null && off === null && blocked === null ? null : (on ?? 0) + (off ?? 0) + (blocked ?? 0),
        shotsOnTarget: on, shotsOffTarget: off, shotsBlocked: blocked,
        corners: statNum(s?.corners), fouls: statNum(s?.fouls), offsides: statNum(s?.offsides), saves: statNum(s?.saves),
        yellowCards: null, redCards: null,
      };
    };
    return { demo: false, note: "", home: team(raw.teams[homeTeamId]), away: team(raw.teams[awayTeamId]) };
  }
  if (!raw || !raw.home || !raw.away) return null;
  const side = (s: any, cards: any): TeamMatchStats => ({
    possession: Number(s.possession ?? 0),
    shots: Number(s.shots ?? 0),
    shotsOnTarget: Number(s.shots_on_target ?? 0),
    shotsOffTarget: null,
    shotsBlocked: null,
    corners: Number(s.corners ?? 0),
    fouls: Number(s.fouls ?? 0),
    offsides: null,
    saves: null,
    yellowCards: Number(cards?.yellow ?? 0),
    redCards: Number(cards?.red ?? 0),
  });
  return {
    demo: raw.demo !== false,
    note: String(raw.note ?? ""),
    home: side(raw.home, raw.cards?.home),
    away: side(raw.away, raw.cards?.away),
  };
}

const OFFICIAL_ROLES = new Set(["REFEREE", "ASSISTANT_1", "ASSISTANT_2", "FOURTH", "COMMISSIONER"]);
/** Feed officials → UI (unknown roles or blank names dropped). */
export function toOfficials(raw: any): MatchOfficial[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((o) => o && OFFICIAL_ROLES.has(o.role) && typeof o.name === "string" && o.name.trim())
    .map((o) => ({ role: o.role, name: String(o.name).trim() }));
}
