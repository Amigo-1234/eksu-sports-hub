"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "../types";
import { adminAction, check, id, Invalid, ok, oneOf, text } from "./util";

/** Hide or restore a fan comment. Runs as the signed-in admin under RLS; audited by trigger. */
export async function moderateFanComment(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db, admin }) => {
    const commentId = id(fd, "id", "Comment");
    const op = oneOf(fd, "op", ["hide", "restore"] as const, "action");
    const reason = text(fd, "reason", { label: "Reason", max: 300 });
    const patch =
      op === "hide"
        ? { hidden_at: new Date().toISOString(), hidden_reason: reason || "Removed by moderator", hidden_by: admin.id }
        : { hidden_at: null, hidden_reason: null, hidden_by: null };
    const rows = check(await db.from("fan_comments").update(patch).eq("id", commentId).select("id"));
    if (!rows?.length) throw new Invalid("Comment not found.");
    revalidatePath("/admin/fan-zone");
    return ok(op === "hide" ? "Comment hidden from the public site." : "Comment restored.");
  });
}

// ── Fan polls (opinion only; votes are never edited) ───────────────────────
export async function createFanPoll(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const question = text(fd, "question", { label: "Question", required: true, max: 140 });
    const options = String(fd.get("options") ?? "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) throw new Invalid("Give at least two answers, one per line.");
    const comp = String(fd.get("competition_id") ?? "");
    check(await db.rpc("admin_create_poll", { p_question: question, p_options: options, p_competition_id: comp || null }));
    revalidatePath("/admin/fan-zone/league");
    return ok("Poll published. Fans can vote now.");
  });
}

export async function closeFanPoll(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    check(await db.rpc("admin_close_poll", { p_poll_id: id(fd, "poll_id", "Poll") }));
    revalidatePath("/admin/fan-zone/league");
    return ok("Poll closed. Results stay visible for 30 days.");
  });
}

// ── Prediction League controls (audited; predictions and points are never edited) ──
export async function setPredictionsPaused(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const paused = oneOf(fd, "op", ["pause", "resume"] as const, "action") === "pause";
    check(await db.rpc("admin_set_predictions_paused", { p_competition_id: id(fd, "competition_id", "Competition"), p_paused: paused }));
    revalidatePath("/admin/fan-zone/league");
    return ok(paused ? "Predictions paused. Saved picks and points are kept." : "Predictions are open again.");
  });
}

export async function renameFan(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const name = text(fd, "name", { label: "Name", required: true, max: 40 });
    check(await db.rpc("admin_fan_rename", { p_device_id: id(fd, "device_id", "Fan"), p_name: name }));
    revalidatePath("/admin/fan-zone/league");
    return ok(`Renamed to “${name}”. Their points are unchanged.`);
  });
}
