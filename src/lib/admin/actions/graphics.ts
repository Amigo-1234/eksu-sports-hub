"use server";

import { competitionRecord, matchRecord, roundUpRecord, type CompetitionRecord, type MatchRecord } from "@/lib/graphics/server";
import { PERIODS, type PeriodId, type RoundUp } from "@/lib/graphics/round-up";
import { assertAdmin } from "../permissions";

/* Read the record again just before an image is made, so an old score, line-up or table is never exported. Reads only. */

type Fresh<T> = { ok: true; record: T } | { ok: false; error: string };

async function fresh<T>(id: string, load: (id: string) => Promise<T | null>, gone: string): Promise<Fresh<T>> {
  const auth = await assertAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };
  try {
    const record = typeof id === "string" ? await load(id) : null;
    return record ? { ok: true, record } : { ok: false, error: gone };
  } catch {
    return { ok: false, error: "The official record could not be checked. Try again." };
  }
}

export async function freshMatchRecord(id: string): Promise<Fresh<MatchRecord>> {
  return fresh(id, matchRecord, "This match is not public, so a graphic cannot be made.");
}
export async function freshCompetitionRecord(id: string): Promise<Fresh<CompetitionRecord>> {
  return fresh(id, competitionRecord, "This competition was not found.");
}
export async function freshRoundUp(period: PeriodId): Promise<Fresh<RoundUp>> {
  return fresh(period, async (p) => (Object.hasOwn(PERIODS, p) ? roundUpRecord(p as PeriodId) : null), "Choose a period.");
}
