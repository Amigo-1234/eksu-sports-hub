"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import type { ActionState } from "../types";
import { notifyIndexNow } from "@/lib/indexnow";
import { getPlayerLinks, getTeams } from "@/lib/data";
import type { SquadMemberRow } from "../data/players";
import { describeDbError } from "../errors";
import { SQUAD_PASTE_MAX, squadPasteIssues, type PastedPlayer } from "../squad-paste";
import { adminAction, bool, check, date, id, int, Invalid, ok, oneOf, optionalId, text } from "./util";

/*
 * Player register, screening decisions and squad membership. Every write is
 * an admin_* RPC: ADMIN re-checked in Postgres, eligibility enforced there,
 * every decision audited. Nothing here writes tables directly.
 */

const done = (msg: string) => {
  revalidatePath("/admin", "layout");
  // A decision can reopen a published line-up: public pages must refresh.
  updateTag(PUBLIC_DATA_TAG);
  return ok(msg);
};

const DECISIONS = ["PENDING", "CLEARED", "REJECTED", "SUSPENDED"] as const;
const POSITIONS = ["GK", "DF", "MF", "FW"] as const;

function studentId(fd: FormData): string {
  const v = text(fd, "student_id", { label: "Student / matric number", required: true, max: 40 });
  if (v.replace(/\s+/g, "").length < 3) throw new Invalid("Student / matric number must be at least 3 characters.");
  return v;
}

export async function registerPlayer(_: ActionState, fd: FormData): Promise<ActionState> {
  let playerId: string | null = null;
  const another = fd.get("another") === "1";
  const res = await adminAction(async ({ db }) => {
    const r = check(
      await db.rpc("admin_register_player", {
        p_display_name: text(fd, "display_name", { label: "Player name", required: true, max: 80 }),
        p_student_id: studentId(fd),
        p_faculty_id: optionalId(fd, "faculty_id"),
        p_department_id: optionalId(fd, "department_id"),
        p_team_id: id(fd, "team_id", "Team"),
        p_season_id: id(fd, "season_id", "Season"),
        p_competition_id: optionalId(fd, "competition_id"),
        p_notes: text(fd, "notes", { label: "Notes", max: 500 }),
      }),
    ) as { player_id: string };
    playerId = r.player_id;
    return done("Player registered. Screening is pending.");
  });
  if (res?.ok && playerId && !another) redirect(`/admin/players/${playerId}?registered=1`);
  return res;
}

/** Tell IndexNow search engines a player's profile (and their team page) changed. Never throws. */
async function pingPlayer(playerId: string) {
  try {
    const [dir, teams] = await Promise.all([getPlayerLinks(), getTeams()]);
    const e = dir.byId.get(playerId);
    if (!e) return;
    const teamPaths = e.teams.map((t) => teams.find((x) => x.id === t.teamId)).map((t) => (t ? `/teams/${t.slug ?? t.id}` : null));
    notifyIndexNow([e.path, ...teamPaths, "/players"], "player updated");
  } catch {
    /* discovery pings are best effort */
  }
}

export async function updatePlayer(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_update_player", {
        p_player_id: id(fd, "player_id", "Player"),
        p_display_name: text(fd, "display_name", { label: "Player name", required: true, max: 80 }),
        p_student_id: studentId(fd),
        p_faculty_id: optionalId(fd, "faculty_id"),
        p_department_id: optionalId(fd, "department_id"),
      }),
    );
    void pingPlayer(String(fd.get("player_id")));
    return done("Player details saved.");
  });
}

export async function openScreening(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_open_screening", {
        p_player_id: id(fd, "player_id", "Player"),
        p_team_id: id(fd, "team_id", "Team"),
        p_season_id: id(fd, "season_id", "Season"),
        p_competition_id: optionalId(fd, "competition_id"),
        p_notes: text(fd, "notes", { label: "Notes", max: 500 }),
      }),
    );
    return done("Screening opened (pending).");
  });
}

export async function decideScreening(_: ActionState, fd: FormData): Promise<ActionState> {
  // From the queue the decided row leaves the list, so the result is shown on the page instead.
  const returnTo = String(fd.get("return_to") ?? "");
  let notice: string | null = null;
  const res = await adminAction(async ({ db }) => {
    const status = oneOf(fd, "status", DECISIONS, "decision");
    const reason = text(fd, "reason", { label: "Reason", max: 300 });
    if ((status === "REJECTED" || status === "SUSPENDED") && !reason) throw new Invalid("A reason is required.");
    const screenedOn = String(fd.get("screened_on") ?? "").trim() ? date(fd, "screened_on", "Screening date") : null;
    const r = check(
      await db.rpc("admin_decide_screening", {
        p_screening_id: id(fd, "screening_id", "Screening"),
        p_status: status,
        p_reason: reason || null,
        p_notes: text(fd, "notes", { label: "Notes", max: 500 }) || null,
        p_screened_on: screenedOn,
      }),
    ) as { reopened_lineups: number };
    const verb = { PENDING: "returned to pending", CLEARED: "cleared", REJECTED: "rejected", SUSPENDED: "suspended" }[status];
    const extra = r.reopened_lineups > 0 ? ` ${r.reopened_lineups} confirmed line-up${r.reopened_lineups > 1 ? "s were" : " was"} reopened.` : "";
    const who = text(fd, "player_name", { label: "Player", max: 120 });
    notice = `${who || "Player"} ${verb}.${extra}`;
    return done(`Player ${verb}.${extra}`);
  });
  if (res?.ok && notice && /^\/admin\/(screening|players\/[0-9a-f-]{36})(\?|$)/.test(returnTo)) {
    const url = new URL(returnTo, "http://local");
    url.searchParams.set("notice", notice);
    redirect(`${url.pathname}${url.search}`);
  }
  return res;
}

export async function addSquadPlayer(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_add_squad_player", {
        p_squad_id: id(fd, "squad_id", "Squad"),
        p_player_id: id(fd, "player_id", "Player"),
        p_shirt_number: int(fd, "shirt_number", "Shirt number", 1, 99),
        p_position: String(fd.get("position") ?? "") ? oneOf(fd, "position", POSITIONS, "position") : null,
        p_is_captain: bool(fd, "is_captain"),
      }),
    );
    return done("Player added to the squad.");
  });
}

export async function updateSquadPlayer(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(
      await db.rpc("admin_update_squad_player", {
        p_squad_player_id: id(fd, "id", "Squad member"),
        p_shirt_number: int(fd, "shirt_number", "Shirt number", 1, 99),
        p_position: String(fd.get("position") ?? "") ? oneOf(fd, "position", POSITIONS, "position") : null,
        p_is_captain: bool(fd, "is_captain"),
      }),
    );
    return done("Squad member updated.");
  });
}

export async function setSquadPlayerActive(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const active = fd.get("active") === "1";
    check(
      await db.rpc("admin_set_squad_player_active", {
        p_squad_player_id: id(fd, "id", "Squad member"),
        p_active: active,
        p_reason: text(fd, "reason", { label: "Reason", max: 300 }) || null,
      }),
    );
    return done(active ? "Membership reactivated." : "Player removed from the active squad (history kept).");
  });
}

/**
 * Import a pasted team sheet (rows already tidied in the browser, checked
 * again here). Each player goes through the same audited RPCs as the single
 * forms: admin_register_player, then admin_add_squad_player. A player without
 * a matric number gets a clearly marked stand-in ("TBC-<team>-…") to replace
 * on their player page later. Names already in the squad are skipped.
 */
export async function importSquadList(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const squadId = id(fd, "squad_id", "Squad");
    const teamId = id(fd, "team_id", "Team");
    const seasonId = id(fd, "season_id", "Season");
    let raw: unknown;
    try {
      raw = JSON.parse(String(fd.get("rows") ?? "[]"));
    } catch {
      throw new Invalid("The list could not be read. Paste it again.");
    }
    if (!Array.isArray(raw) || raw.length === 0) throw new Invalid("There are no players to add.");
    if (raw.length > SQUAD_PASTE_MAX) throw new Invalid(`Add at most ${SQUAD_PASTE_MAX} players at a time.`);
    const rows: PastedPlayer[] = raw.map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const name = String(o.name ?? "").trim().replace(/\s+/g, " ");
      const shirt = Number(o.shirt);
      const position = POSITIONS.includes(o.position as never) ? (o.position as PastedPlayer["position"]) : null;
      const matric = String(o.matric ?? "").trim().slice(0, 40) || null;
      if (name.length < 2 || name.length > 80) throw new Invalid(`"${name || "?"}" is not a valid player name.`);
      if (!Number.isInteger(shirt) || shirt < 1 || shirt > 99) throw new Invalid(`${name} needs a shirt number from 1 to 99.`);
      return { name, shirt, position, captain: o.captain === true, matric };
    });

    const squad = check(await db.rpc("admin_squad", { p_team_id: teamId, p_season_id: seasonId })) as { squad: { id: string } | null; members: SquadMemberRow[] };
    if (squad.squad?.id !== squadId) throw new Invalid("That squad no longer matches this team and season. Reload the page.");
    const active = squad.members.filter((m) => m.active);
    const issues = squadPasteIssues(rows, active.map((m) => m.shirt_number));
    if (issues.length) throw new Invalid(issues[0]);
    const team = check(await db.from("teams").select("code").eq("id", teamId).single()) as { code: string };
    const existing = new Set(active.map((m) => (m.name ?? "").toLowerCase()));

    let added = 0;
    const skipped: string[] = [];
    for (const r of rows) {
      if (existing.has(r.name.toLowerCase())) {
        skipped.push(`${r.name} (already in the squad)`);
        continue;
      }
      const reg = await db.rpc("admin_register_player", {
        p_display_name: r.name,
        p_student_id: r.matric ?? `TBC-${team.code}-${randomBytes(3).toString("hex").toUpperCase()}`,
        p_faculty_id: null,
        p_department_id: null,
        p_team_id: teamId,
        p_season_id: seasonId,
        p_competition_id: null,
        p_notes: r.matric ? "Added from a pasted team list." : "Added from a pasted team list. Matric number still needed.",
      });
      if (reg.error) {
        skipped.push(`${r.name} (${describeDbError(reg.error)})`);
        continue;
      }
      const sq = await db.rpc("admin_add_squad_player", {
        p_squad_id: squadId,
        p_player_id: (reg.data as { player_id: string }).player_id,
        p_shirt_number: r.shirt,
        p_position: r.position,
        p_is_captain: r.captain,
      });
      if (sq.error) skipped.push(`${r.name} (registered, but not added to the squad: ${describeDbError(sq.error)})`);
      else added++;
    }
    if (!added && skipped.length) throw new Invalid(`No players were added: ${skipped.slice(0, 3).join("; ")}`);
    return done(`${added} player${added === 1 ? "" : "s"} added to the squad.${skipped.length ? ` Skipped: ${skipped.join("; ")}.` : ""}`);
  });
}

/**
 * Which of these names are already registered, and with which teams, so the
 * admin can spot a player about to be added twice. Names and teams only.
 */
export async function findRegisteredNames(names: string[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  if (!Array.isArray(names)) return out;
  const wanted = [...new Set(names.filter((n) => typeof n === "string").map((n) => n.trim().slice(0, 80)).filter((n) => n.length >= 2))].slice(0, SQUAD_PASTE_MAX);
  await adminAction(async ({ db }) => {
    for (let i = 0; i < wanted.length; i += 10) {
      const part = wanted.slice(i, i + 10);
      const found = await Promise.all(
        part.map((n) => db.from("players").select("id, squad_players(active, squad:squad_id(team:team_id(short_name)))").ilike("display_name", n.replace(/[\\%_]/g, "\\$&")).limit(5)),
      );
      part.forEach((n, j) => {
        const rows = (found[j].data ?? []) as unknown as { squad_players: { squad: { team: { short_name: string } | null } | null }[] }[];
        if (rows.length) out[n.toLowerCase()] = [...new Set(rows.flatMap((r) => r.squad_players.map((s) => s.squad?.team?.short_name ?? "")).filter(Boolean))];
      });
    }
    return ok("");
  });
  return out;
}

/** Show or hide a player's public profile page (consent / safeguarding). Squad lists are unchanged. */
export async function setPlayerJerseyName(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const name = text(fd, "jersey_name", { label: "Jersey name", max: 20 });
    check(await db.rpc("admin_set_player_jersey_name", { p_player_id: id(fd, "player_id", "Player"), p_jersey_name: name }));
    void pingPlayer(String(fd.get("player_id")));
    return done(name ? `Jersey name set to ${name.toUpperCase()}.` : "Jersey name cleared.");
  });
}

export async function setPlayerPublicProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const show = fd.get("public") === "1";
    check(await db.rpc("admin_set_player_public_profile", { p_player_id: id(fd, "player_id", "Player"), p_public: show }));
    void pingPlayer(String(fd.get("player_id")));
    return done(show ? "Public profile shown." : "Public profile hidden. It disappears from the site and sitemap within a minute.");
  });
}

/** Swap two squad members' shirt numbers in one audited step. */
export async function swapShirts(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const a = id(fd, "a", "First player");
    const b = id(fd, "b", "Second player");
    if (a === b) throw new Invalid("Choose two different players.");
    check(await db.rpc("admin_swap_shirts", { p_a: a, p_b: b }));
    return done("Shirt numbers swapped.");
  });
}
