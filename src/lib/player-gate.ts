/**
 * Player profile gate, run in proxy before the page renders.
 *
 * Pages under the shared loading.tsx stream, and once streaming starts the
 * HTTP status is fixed at 200, so a missing player could only ever be a
 * "soft 404". Checking the address first lets the server answer with the
 * real status: 404 for unknown, hidden, opted-out or placeholder players,
 * a 308 to the current address for old or misspelt names, and 503 (retry
 * later) when the database cannot be reached, never a false 404.
 *
 * Pure decision logic plus a small PostgREST call; no shared state.
 */
import { idKeyFromSlug, playerSlug } from "./players.ts";

/** PostgREST/Postgres "function does not exist": a database not migrated yet (not an outage). */
export const isMissingFunction = (e: { code?: string } | null | undefined) => e?.code === "PGRST202" || e?.code === "42883";

export type LookupRow = { player_id: string; player_name: string; prefix_shared: boolean };

export type LookupResult =
  | { ok: true; rows: LookupRow[] }
  /** The database has no lookup function yet: let the page decide (old behaviour). */
  | { ok: false; reason: "missing-function" }
  /** Network error, timeout or server error: temporary. */
  | { ok: false; reason: "unavailable" };

export type GateDecision =
  | { kind: "pass" }
  | { kind: "not-found" }
  | { kind: "redirect"; to: string }
  | { kind: "unavailable" };

/** The profile slug from a /players/<slug> path, or null for other paths (incl. /players itself). */
export function profileSlug(pathname: string): string | null {
  const m = pathname.match(/^\/players\/([^/]+)\/?$/);
  return m ? m[1] : null;
}

/** Canonical address for a looked-up player (same rule as buildDirectory). */
export function canonicalPath(row: LookupRow): string {
  return `/players/${playerSlug(row.player_name, row.prefix_shared ? row.player_id : row.player_id.slice(0, 8))}`;
}

export function decide(pathname: string, lookup: LookupResult | null): GateDecision {
  const slug = profileSlug(pathname);
  if (slug === null) return { kind: "pass" };
  if (!idKeyFromSlug(slug)) return { kind: "not-found" };
  if (!lookup) return { kind: "pass" };
  if (!lookup.ok) return lookup.reason === "missing-function" ? { kind: "pass" } : { kind: "unavailable" };
  // None: unknown, hidden, opted out or placeholder. Two: an ambiguous short key.
  if (lookup.rows.length !== 1) return { kind: "not-found" };
  const to = canonicalPath(lookup.rows[0]);
  let current = pathname.replace(/\/$/, "");
  try {
    current = decodeURIComponent(current);
  } catch {
    return { kind: "not-found" };
  }
  return current === to ? { kind: "pass" } : { kind: "redirect", to };
}

/** Ask the database whether a profile key exists (anonymous, read-only RPC). */
export async function lookupPlayer(
  key: string,
  env: { url?: string; key?: string },
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4000,
): Promise<LookupResult> {
  if (!env.url || !env.key) return { ok: false, reason: "missing-function" };
  try {
    const res = await fetchImpl(`${env.url.replace(/\/$/, "")}/rest/v1/rpc/public_player_lookup`, {
      method: "POST",
      headers: { apikey: env.key, Authorization: `Bearer ${env.key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ p_key: key }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      const rows = (await res.json()) as unknown;
      return Array.isArray(rows) ? { ok: true, rows: rows as LookupRow[] } : { ok: false, reason: "unavailable" };
    }
    // PostgREST: function not in the schema cache (database not migrated yet).
    if (res.status === 404) {
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      if (body?.code === "PGRST202") return { ok: false, reason: "missing-function" };
    }
    return { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
