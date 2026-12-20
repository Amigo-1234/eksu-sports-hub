import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyIndexNow } from "./indexnow";

/*
 * Match changes → IndexNow. Runs in the background of the every-minute dispatch
 * call, at most once every 2 minutes: one small query for real matches changed
 * since the last check that are scheduled, finished, postponed, cancelled or
 * abandoned. In-play updates (1H/HT/2H) are skipped; the full-time change is
 * what matters. notifyIndexNow de-duplicates repeats.
 */

const EVERY_MS = 2 * 60_000;
let lastCheck = Date.now() - 15 * 60_000;
let lastRun = 0;
let running = false;

export function kickIndexNowMatches(db: SupabaseClient): void {
  if (running || Date.now() - lastRun < EVERY_MS) return;
  running = true;
  lastRun = Date.now();
  const since = new Date(lastCheck).toISOString();
  const checkedAt = Date.now();
  db.from("matches")
    .select("id, status, competition_id, home:home_team_id(id, slug), away:away_team_id(id, slug)")
    .eq("is_demo", false)
    .gt("updated_at", since)
    .in("status", ["SCHEDULED", "FT", "POSTPONED", "CANCELLED", "ABANDONED"])
    .limit(40)
    .then(({ data, error }) => {
      if (error) throw new Error(error.message);
      lastCheck = checkedAt;
      type Row = { id: string; status: string; competition_id: string; home: { id: string; slug: string | null } | null; away: { id: string; slug: string | null } | null };
      const rows = (data ?? []) as unknown as Row[];
      if (rows.length === 0) return;
      const team = (t: Row["home"]) => (t ? `/teams/${t.slug ?? t.id}` : null);
      const paths = rows.flatMap((m) => [`/matches/${m.id}`, team(m.home), team(m.away), `/competitions/${m.competition_id}`, m.status === "FT" ? "/results" : "/fixtures"]);
      notifyIndexNow([...new Set(paths)], "match updated");
    })
    .then(
      () => (running = false),
      (e) => {
        running = false;
        console.error("[indexnow] match check failed:", e instanceof Error ? e.message : e);
      },
    );
}
