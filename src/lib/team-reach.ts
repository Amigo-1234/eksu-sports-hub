import "server-only";
import { serviceClient } from "./registration/server";

/*
 * Real reach: how many different devices have opened this team's match pages
 * (match_audience_viewers, recorded by the match page's audience tracker).
 * Counted server-side with the service key, cached per team for 10 minutes so
 * busy pages never add database load. null when unavailable.
 */
const TTL_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: number | null }>();

export async function teamReach(teamId: string, matchIds: string[]): Promise<number | null> {
  const hit = cache.get(teamId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  let value: number | null = null;
  try {
    const db = serviceClient();
    if (db && matchIds.length) {
      const { data, error } = await db.from("match_audience_viewers").select("device_id").in("match_id", matchIds.slice(0, 300)).limit(20000);
      if (!error) value = new Set(((data ?? []) as { device_id: string }[]).map((r) => r.device_id)).size;
    }
  } catch {
    value = null;
  }
  cache.set(teamId, { at: Date.now(), value });
  return value;
}

/** Show the reach line (instead of the raw follower count) once it is meaningful. */
export const REACH_THRESHOLD = 20;
