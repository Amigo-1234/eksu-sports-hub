"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { redirect } from "next/navigation";
import { describeDbError } from "../errors";
import { checkRows, kickoffIso, readSubmittedRows, type ExistingFixture } from "../fixture-import";
import { fromWatInput } from "../time";
import type { ActionState } from "../types";
import { adminAction, check, id, int, Invalid, ok, oneOf, optionalId, text } from "./util";

/*
 * Everything here goes through admin_* RPCs (SECURITY DEFINER, explicit
 * ADMIN check, row lock, audit). No action ever writes score, clock or
 * sequence columns: scores are always re-derived from events.
 */

const done = (msg: string) => {
  revalidatePath("/admin", "layout");
  updateTag(PUBLIC_DATA_TAG); // public pages see admin changes immediately
  return ok(msg);
};

function kickoff(fd: FormData): string {
  const iso = fromWatInput(String(fd.get("scheduled_at") ?? ""));
  if (!iso) throw new Invalid("Enter a valid kick-off date and time (campus time, WAT).");
  return iso;
}

function fixtureArgs(fd: FormData) {
  const home = id(fd, "home_team_id", "Home team");
  const away = id(fd, "away_team_id", "Away team");
  if (home === away) throw new Invalid("Home and away team must be different.");
  const group = optionalId(fd, "group_id");
  const stage = optionalId(fd, "stage_id");
  if (group && !stage) throw new Invalid("Choose the stage the group belongs to.");
  return {
    p_stage_id: stage,
    p_group_id: group,
    p_round_label: text(fd, "round_label", { label: "Matchday / round", max: 60 }),
    p_home_team_id: home,
    p_away_team_id: away,
    p_venue_id: optionalId(fd, "venue_id"),
    p_scheduled_at: kickoff(fd),
  };
}

export async function createFixture(_: ActionState, fd: FormData): Promise<ActionState> {
  let newId: string | null = null;
  const another = fd.get("another") === "1";
  const res = await adminAction(async ({ db }) => {
    newId = check(await db.rpc("admin_create_match", { p_competition_id: id(fd, "competition_id", "Competition"), ...fixtureArgs(fd) })) as string;
    return done("Fixture created.");
  });
  if (res?.ok && newId && !another) redirect(`/admin/matches/${newId}?created=1`);
  return res;
}

/**
 * Saves fixtures the admin confirmed on the import page. Each one goes through
 * admin_create_match like the single form (ADMIN check, entry rules, audit).
 * Rows are checked again here against what is on the site now, so a double tap
 * or a second admin cannot create the same fixture twice.
 */
export async function importFixtures(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const competition = id(fd, "competition_id", "Competition");
    const stage = optionalId(fd, "stage_id");
    const rows = readSubmittedRows(String(fd.get("rows") ?? ""));
    if (typeof rows === "string") throw new Invalid(rows);

    const teamIds = [...new Set(rows.flatMap((r) => [r.homeId, r.awayId]))];
    const [existing, entries] = await Promise.all([
      db.from("matches").select("id, competition_id, home_team_id, away_team_id, scheduled_at, status").eq("competition_id", competition).in("home_team_id", teamIds),
      db.from("competition_entries").select("team_id, stage_id, group_id").eq("competition_id", competition).in("team_id", teamIds),
    ]);
    const checks = checkRows(rows, competition, check(existing) as ExistingFixture[]);
    const bad = checks.findIndex((c) => c.stop.length);
    if (bad >= 0) throw new Invalid(`Fixture ${bad + 1}: ${checks[bad].stop[0]}`);
    const groupOf = new Map((check(entries) as { team_id: string; stage_id: string | null; group_id: string | null }[]).filter((e) => e.stage_id === stage).map((e) => [e.team_id, e.group_id]));

    let added = 0;
    const failed: string[] = [];
    for (const [i, r] of rows.entries()) {
      const g = groupOf.get(r.homeId);
      const res = await db.rpc("admin_create_match", {
        p_competition_id: competition,
        p_stage_id: stage,
        p_group_id: stage && g && g === groupOf.get(r.awayId) ? g : null,
        p_round_label: r.round,
        p_home_team_id: r.homeId,
        p_away_team_id: r.awayId,
        p_venue_id: r.venueId || null,
        p_scheduled_at: kickoffIso(r),
      });
      if (res.error) failed.push(`fixture ${i + 1} (${describeDbError(res.error)})`);
      else added++;
    }
    if (!added) throw new Invalid(`No fixtures were added: ${failed.slice(0, 3).join("; ")}`);
    return done(`${added} fixture${added === 1 ? "" : "s"} added.${failed.length ? ` Not added: ${failed.join("; ")}.` : ""}`);
  });
}

export async function updateFixture(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(await db.rpc("admin_update_fixture", { p_match_id: id(fd, "match_id", "Match"), ...fixtureArgs(fd) }));
    return done("Fixture updated.");
  });
}

export async function setMatchOutcome(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const status = oneOf(fd, "status", ["POSTPONED", "CANCELLED", "ABANDONED"] as const, "outcome");
    const reason = text(fd, "reason", { label: "Reason", required: true, max: 300 });
    if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== status) throw new Invalid(`Type ${status} to confirm.`);
    check(await db.rpc("admin_set_match_outcome", { p_match_id: id(fd, "match_id", "Match"), p_status: status, p_reason: reason }));
    return done(`Match marked ${status.toLowerCase()}.`);
  });
}

export async function rescheduleMatch(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_reschedule_match", {
        p_match_id: id(fd, "match_id", "Match"),
        p_scheduled_at: kickoff(fd),
        p_reason: text(fd, "reason", { label: "Note", max: 300 }),
      }),
    );
    return done("Match rescheduled.");
  });
}

export async function assignOperators(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const primary = id(fd, "primary", "Primary operator");
    const backup = optionalId(fd, "backup");
    if (backup === primary) throw new Invalid("Primary and backup must be different people.");
    check(await db.rpc("admin_assign_operators", { p_match_id: id(fd, "match_id", "Match"), p_primary: primary, p_backup: backup }));
    return done(backup ? "Primary and backup assigned." : "Primary operator assigned.");
  });
}

/**
 * One primary operator for several fixtures. Goes through the same database
 * function as a single assignment, once per match, so roles, audit records and
 * operator access behave the same. Fixtures that have a primary or are no
 * longer scheduled are left alone; an existing backup is kept.
 */
export async function assignSeveral(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const primary = id(fd, "primary", "Operator");
    const ids = [...new Set(fd.getAll("match_ids").map(String))].filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    if (!ids.length) throw new Invalid("Tick at least one match.");
    if (ids.length > 40) throw new Invalid("Choose up to 40 matches at a time.");
    type Row = { id: string; status: string; scheduled_at: string; operator_assignments: { user_id: string; role: string; active: boolean }[] | null };
    const rows = check(await db.from("matches").select("id, status, scheduled_at, operator_assignments(user_id, role, active)").in("id", ids)) as unknown as Row[];
    const open = rows.filter((m) => m.status === "SCHEDULED" && !(m.operator_assignments ?? []).some((a) => a.active && a.role === "PRIMARY"));
    let done_ = 0;
    const errors = new Set<string>();
    for (const m of open) {
      const backup = (m.operator_assignments ?? []).find((a) => a.active && a.role === "BACKUP" && a.user_id !== primary)?.user_id ?? null;
      const r = await db.rpc("admin_assign_operators", { p_match_id: m.id, p_primary: primary, p_backup: backup });
      if (r.error) errors.add(describeDbError(r.error));
      else done_ += 1;
    }
    if (!done_) throw new Invalid([...errors][0] ?? "These matches already have a primary operator.");
    const times = open.map((m) => Date.parse(m.scheduled_at)).sort((a, b) => a - b);
    const close = times.some((t, i) => i > 0 && t - times[i - 1] < 2 * 3600_000);
    const left = ids.length - done_;
    return done([`Assigned to ${done_} match${done_ === 1 ? "" : "es"}.`, left && `${left} left unchanged${errors.size ? `: ${[...errors][0]}` : " (already covered or no longer scheduled)."}`, close && "Some of these start less than 2 hours apart: check one person can do them."].filter(Boolean).join(" "));
  });
}

export async function clearAssignments(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(await db.rpc("admin_clear_assignments", { p_match_id: id(fd, "match_id", "Match") }));
    return done("Operators removed from this match.");
  });
}

// ── Corrections ──────────────────────────────────────────────────────────────
export async function voidEvent(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_void_event", {
        p_match_id: id(fd, "match_id", "Match"),
        p_event_id: id(fd, "event_id", "Event"),
        p_reason: text(fd, "reason", { label: "Correction reason", required: true, max: 300 }),
      }),
    );
    return done("Event voided. Score re-derived from the remaining events.");
  });
}

export async function addEvent(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    // Client-generated id makes a double submit idempotent (the RPC replays it).
    const eventId = optionalId(fd, "event_id") ?? randomUUID();
    const extra = String(fd.get("minute_extra") ?? "").trim();
    check(
      await db.rpc("admin_add_event", {
        p_match_id: id(fd, "match_id", "Match"),
        p_event_id: eventId,
        p_type: text(fd, "type", { label: "Event type", required: true, max: 40 }),
        p_team_id: id(fd, "team_id", "Team"),
        p_period: int(fd, "period", "Period", 1, 2),
        p_minute: int(fd, "minute", "Minute", 0, 200), // the database checks the range for this match's half length
        p_minute_extra: extra ? int(fd, "minute_extra", "Added time", 0, 60) : 0,
        p_player_id: optionalId(fd, "player_id"),
        p_related_player_id: optionalId(fd, "related_player_id"),
        p_reason: text(fd, "reason", { label: "Correction reason", required: true, max: 300 }),
      }),
    );
    return done("Event added. Score re-derived.");
  });
}

/** Name, change or clear (empty) the player of a goal/penalty/injury. Same event: no second goal or alert. */
export async function assignEventPlayer(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_assign_event_player", {
        p_match_id: id(fd, "match_id", "Match"),
        p_event_id: id(fd, "event_id", "Event"),
        p_player_id: optionalId(fd, "player_id"),
        p_reason: text(fd, "reason", { label: "Reason", required: true, max: 300 }),
      }),
    );
    return done("Player updated on the event. The live page, scorers and stats follow.");
  });
}

/** In one match, swap a provisional player ("F8 Player 7") for a real squad member. */
export async function replacePlaceholder(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_replace_placeholder", {
        p_match_id: id(fd, "match_id", "Match"),
        p_placeholder_id: id(fd, "placeholder_id", "Provisional player"),
        p_player_id: id(fd, "player_id", "Real player"),
        p_reason: text(fd, "reason", { label: "Reason", max: 300 }),
      }),
    );
    return done("Provisional player replaced in this match (line-up and events).");
  });
}

/** Name, change or clear the assist on a goal (same event; no new goal or alert). */
export async function assignEventAssist(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_assign_event_assist", {
        p_match_id: id(fd, "match_id", "Match"),
        p_event_id: id(fd, "event_id", "Event"),
        p_player_id: optionalId(fd, "player_id"),
        p_reason: text(fd, "reason", { label: "Reason", required: true, max: 300 }),
      }),
    );
    return done("Assist updated on the goal.");
  });
}

const OFFICIAL_ROLES = ["REFEREE", "ASSISTANT_1", "ASSISTANT_2", "FOURTH", "COMMISSIONER"] as const;
/** Referee and other officials for a match (shown publicly). Empty names are removed. */
export async function setOfficials(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const officials = OFFICIAL_ROLES.map((role) => ({ role, name: String(fd.get(`official_${role}`) ?? "").trim().slice(0, 60) })).filter((o) => o.name);
    check(await db.rpc("admin_set_officials", { p_match_id: id(fd, "match_id", "Match"), p_officials: officials }));
    return done(officials.length ? "Match officials saved." : "Match officials cleared.");
  });
}

/**
 * Result for a fixture that was not run on the live console: a walkover
 * (awarded score, no events) or a played match whose scorers come later
 * (goals recorded without a player, so they show up for naming).
 */
export async function recordResult(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const kind = oneOf(fd, "kind", ["RESULT", "WALKOVER"] as const, "result type");
    const home = int(fd, "home_score", "Home score", 0, 50);
    const away = int(fd, "away_score", "Away score", 0, 50);
    const note = text(fd, "note", { label: "Note", required: true, max: 250 });
    if (kind === "WALKOVER" && home === away) throw new Invalid("A walkover needs a winner (e.g. 3–0).");
    if (fd.get("confirm") !== "on") throw new Invalid("Tick the box to confirm the result.");
    check(await db.rpc("admin_record_result", { p_match_id: id(fd, "match_id", "Match"), p_kind: kind, p_home: home, p_away: away, p_note: note }));
    return done(kind === "WALKOVER" ? `Walkover recorded (${home}–${away}). Standings updated.` : `Result recorded (${home}–${away}). Name the scorers under Events.`);
  });
}
