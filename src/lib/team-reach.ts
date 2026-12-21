import "server-only";
import { serviceClient } from "./registration/server";

/*
 * Real reach: how many different devices have opened this team's match pages
 * (match_audience_viewers, recorded by the match page's audience tracker).
 * Counted server-side with the service key, cached per team for 10 minutes so
 * busy pages never add database load. null when unavailable.
 */
const TTL_MS = 10 * 60_000;
const FAIL_TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: number | null }>();

export async function teamReach(teamId: string, matchIds: string[]): Promise<number | null> {
  const hit = cache.get(teamId);
  // Successes are kept 10 minutes; failures only 1 minute, so a hiccup never hides the figure for long.
  if (hit && Date.now() - hit.at < (hit.value === null ? FAIL_TTL_MS : TTL_MS)) return hit.value;
  let value: number | null = null;
  try {
    const db = serviceClient();
    if (!db) console.error("[team-reach] service client unavailable");
    else if (matchIds.length) {
      const devices = new Set<string>();
      // Page through (PostgREST returns at most 1,000 rows per request).
      for (let from = 0; from < 20_000; from += 1000) {
        const { data, error } = await db
          .from("match_audience_viewers")
          .select("device_id")
          .in("match_id", matchIds.slice(0, 200))
          .order("device_id")
          .range(from, from + 999);
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as { device_id: string }[];
        for (const r of rows) devices.add(r.device_id);
        if (rows.length < 1000) break;
      }
      value = devices.size;
    }
  } catch (e) {
    console.error("[team-reach] failed:", e instanceof Error ? e.message : e);
    value = null;
  }
  cache.set(teamId, { at: Date.now(), value });
  return value;
}

/** Show the reach line (instead of the raw follower count) once it is meaningful. */
export const REACH_THRESHOLD = 20;
