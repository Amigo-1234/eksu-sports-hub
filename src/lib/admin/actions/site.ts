"use server";

import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { FEATURED_DEFAULT_HOURS, FEATURED_KICKER_MAX } from "@/lib/featured-match";
import type { ActionState } from "../types";
import { adminAction, check, id, Invalid, ok, text } from "./util";

/** Homepage countdown: feature one match (replacing any other), or switch it off. */
export async function setFeaturedMatch(_: ActionState, fd: FormData): Promise<ActionState> {
  return adminAction(async ({ db }) => {
    const off = fd.get("off") === "1";
    let value: Record<string, unknown> | null = null;
    if (!off) {
      const matchId = id(fd, "match_id", "Match");
      const kicker = text(fd, "kicker", { label: "Banner title", max: FEATURED_KICKER_MAX }) || "Matchday Countdown";
      const m = check(await db.from("matches").select("id, status").eq("id", matchId).maybeSingle());
      if (!m) throw new Invalid("That match was not found.");
      value = { matchId, kicker, hideAfterHours: FEATURED_DEFAULT_HOURS };
    }
    check(await db.from("site_settings").upsert({ key: "featured_match", value, updated_at: new Date().toISOString() }));
    updateTag(PUBLIC_DATA_TAG);
    revalidatePath("/");
    revalidatePath("/admin", "layout");
    return ok(off ? "Homepage countdown switched off." : "This match is now the homepage countdown.");
  });
}
