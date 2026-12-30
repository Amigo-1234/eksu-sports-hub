"use server";

import type { GraphicMatch } from "@/lib/graphics/match-graphic";
import { graphicMatch } from "@/lib/graphics/server";
import { assertAdmin } from "../permissions";

/** Reads the match again just before an image is made, so an old score is never exported. Reads only. */
export async function freshGraphicMatch(id: string): Promise<{ ok: true; match: GraphicMatch } | { ok: false; error: string }> {
  const auth = await assertAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };
  try {
    const match = typeof id === "string" ? await graphicMatch(id) : null;
    return match ? { ok: true, match } : { ok: false, error: "This match is not public, so a graphic cannot be made." };
  } catch {
    return { ok: false, error: "The match record could not be checked. Try again." };
  }
}
