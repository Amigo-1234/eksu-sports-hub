import "server-only";
import { mediaAwaitingReview } from "./media";
import { dateKey } from "@/lib/format";
import { STORIES } from "@/lib/news/stories";
import { buildTasks, venueConfirmed, type TaskGroup } from "../matchday";
import { formatWatDateTime } from "../time";
import type { LiveMatch, MatchRow } from "../types";
import { adminDb, must } from "./db";
import { listLiveMatches, listMatches } from "./matches";
import { listStaff } from "./staff";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

export interface Warning {
  kind: "no-primary" | "setup" | "squad" | "no-result" | "scorer";
  severity: "high" | "medium";
  title: string;
  detail: string;
  href: string;
}

export interface Dashboard {
  counts: {
    live: number;
    today: number;
    upcoming: number;
    completed: number;
    activeCompetitions: number;
    teams: number;
    operators: number;
    withoutOperator: number;
  };
  live: LiveMatch[];
  todayMatches: MatchRow[];
  /** Scheduled in the next 7 days, soonest first. */
  nextMatches: MatchRow[];
  warnings: Warning[];
  readiness: Readiness[];
  /** Actionable to-do lists (results, operators, line-ups, reports, news drafts). */
  tasks: TaskGroup[];
}

/** Pre-match checklist for one upcoming match (next 7 days). */
export interface Readiness {
  id: string;
  label: string;
  competition: string;
  scheduledAt: string;
  operator: boolean;
  homeLineup: boolean;
  awayLineup: boolean;
  venue: boolean;
  officials: boolean;
}

async function count(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const r = await q;
  if (r.error) throw new Error("Could not load dashboard counts.");
  return r.count ?? 0;
}

export async function getDashboard(): Promise<Dashboard> {
  const { db } = await adminDb();
  const nowIso = new Date().toISOString();
  const head = { count: "exact" as const, head: true };

  const [live, todayMatches, upcoming, completed, activeCompetitions, teams, staff, scheduled, competitions, squads] = await Promise.all([
    listLiveMatches(),
    listMatches({ from: dateKey(Date.now()), to: dateKey(Date.now()) }),
    count(db.from("matches").select("id", head).eq("status", "SCHEDULED").gte("scheduled_at", nowIso)),
    count(db.from("matches").select("id", head).eq("status", "FT")),
    count(db.from("competitions").select("id", head).eq("status", "ACTIVE")),
    count(db.from("teams").select("id", head).eq("active", true)),
    listStaff(),
    listMatches({ status: "scheduled", from: dateKey(Date.now()) }, 500),
    db
      .from("competitions")
      .select("id, name, short_name, status, season_id, competition_stages(count), competition_entries(team_id, team:teams(id, name, short_name))")
      .neq("status", "ARCHIVED"),
    db.from("squads").select("team_id, season_id, squad_players(count)"),
  ]);

  const warnings: Warning[] = [];
  const now = Date.now();
  const upcomingScheduled = scheduled.rows.filter((m) => Date.parse(m.scheduled_at) >= now - 15 * 60_000);
  const withoutOperator = upcomingScheduled.filter((m) => !m.assignments.some((a) => a.role === "PRIMARY"));
  const squadSize = new Map<string, number>();
  for (const s of (must(squads, "squads") as any[]) ?? []) squadSize.set(`${s.team_id}:${s.season_id}`, s.squad_players?.[0]?.count ?? 0);
  const flagged = new Set<string>();
  for (const c of (must(competitions, "competitions") as any[]) ?? []) {
    const stages = c.competition_stages?.[0]?.count ?? 0;
    const entries = c.competition_entries ?? [];
    if (stages === 0 || entries.length < 2) {
      warnings.push({
        kind: "setup",
        severity: "medium",
        title: `${c.name} setup is unfinished`,
        detail: [stages === 0 ? "no stages" : null, entries.length < 2 ? `${entries.length} team${entries.length === 1 ? "" : "s"} entered` : null]
          .filter(Boolean)
          .join(", "),
        href: `/admin/competitions/${c.id}`,
      });
    }
    if (c.status !== "ACTIVE") continue;
    for (const e of entries) {
      const key = `${e.team_id}:${c.season_id}`;
      if (flagged.has(key) || !e.team) continue;
      const size = squadSize.get(key);
      if (size === undefined || size === 0) {
        flagged.add(key);
        warnings.push({
          kind: "squad",
          severity: "medium",
          title: `${e.team.name} has no squad`,
          detail: `Entered in ${c.short_name} but has no players registered for its season.`,
          href: `/admin/teams/${e.team_id}`,
        });
      }
    }
  }

  // Extra checks are best-effort: a failure here must never take the dashboard down.
  let readiness: Readiness[] = [];
  let tasks: TaskGroup[] = [];
  try {
    const checks = must(await db.rpc("admin_dashboard_checks"), "dashboard checks") as {
      stale: { id: string; label: string }[];
      unnamed: { match_id: string; label: string; n: number }[];
      readiness: { id: string; home_lineup: boolean; away_lineup: boolean; venue: string; officials: boolean }[];
    };

    // Readiness for the next 7 days.
    const info = new Map((checks.readiness ?? []).map((x) => [x.id, x]));
    const weekAhead = upcomingScheduled.filter((m) => Date.parse(m.scheduled_at) <= now + 7 * 864e5).slice(0, 40);
    readiness = weekAhead.map((m) => {
      const x = info.get(m.id);
      const venueName = x?.venue ?? "";
      return {
        id: m.id,
        label: `${m.home.short_name} v ${m.away.short_name}`,
        competition: m.competition.short_name,
        scheduledAt: m.scheduled_at,
        operator: m.assignments.some((a) => a.role === "PRIMARY"),
        homeLineup: !!x?.home_lineup,
        awayLineup: !!x?.away_lineup,
        venue: venueConfirmed(venueName),
        officials: !!x?.officials,
      };
    });

    const [recentFt, news, mediaQueue] = await Promise.all([
      listMatches({ status: "ft", from: dateKey(now - 7 * 864e5) }, 100),
      db.from("news_posts").select("id, title, status, match_id, updated_at").order("updated_at", { ascending: false }).limit(300),
      mediaAwaitingReview(),
    ]);
    const posts = (must(news, "news") as { id: string; title: string; status: string; match_id: string | null; updated_at: string }[]) ?? [];
    const reported = new Set<string>([
      ...posts.filter((p) => p.match_id).map((p) => p.match_id as string),
      ...STORIES.filter((s) => s.published && s.matchId).map((s) => s.matchId as string),
    ]);
    tasks = buildTasks({
      now,
      formatTime: formatWatDateTime,
      stale: checks.stale ?? [],
      unnamed: checks.unnamed ?? [],
      upcoming: weekAhead.map((m) => {
        const x = info.get(m.id);
        return {
          id: m.id,
          label: `${m.home.short_name} v ${m.away.short_name}`,
          competition: m.competition.short_name,
          scheduledAt: m.scheduled_at,
          primary: m.assignments.some((a) => a.role === "PRIMARY"),
          homeLineup: !!x?.home_lineup,
          awayLineup: !!x?.away_lineup,
          homeName: m.home.short_name,
          awayName: m.away.short_name,
          venueName: x?.venue ?? m.venue?.short_name ?? null,
        };
      }),
      finishedWithoutReport: recentFt.rows
        .filter((m) => !reported.has(m.id))
        .reverse()
        .map((m) => ({ id: m.id, label: `${m.home.short_name} ${m.home_score}–${m.away_score} ${m.away.short_name}`, scheduledAt: m.scheduled_at })),
      newsDrafts: posts.filter((p) => p.status === "DRAFT").map((p) => ({ id: p.id, title: p.title, updatedAt: p.updated_at })),
      mediaQueue,
    });
  } catch (e) {
    console.error("[dashboard] extra checks unavailable:", e instanceof Error ? e.message : e);
  }

  return {
    readiness,
    tasks,
    counts: {
      live: live.length,
      today: todayMatches.rows.length,
      upcoming,
      completed,
      activeCompetitions,
      teams,
      operators: staff.filter((s) => !s.deactivated_at && s.roles.includes("OPERATOR")).length,
      withoutOperator: withoutOperator.length,
    },
    live,
    todayMatches: todayMatches.rows,
    nextMatches: upcomingScheduled.filter((m) => Date.parse(m.scheduled_at) <= now + 7 * 864e5),
    warnings: warnings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1)),
  };
}

