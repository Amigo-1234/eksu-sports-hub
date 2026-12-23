/**
 * Matchday Control Centre and dashboard task logic. Pure functions only (no
 * database, no React) so the rules are unit-tested in tests/matchday-control.test.ts
 * and shared by /admin and /admin/matchday.
 */

export type LineupState = "NONE" | "DRAFT" | "CONFIRMED";
export type StepState = "done" | "todo" | "warn" | "na";

/** Venue names that mean "not decided yet". */
export function venueConfirmed(name: string | null | undefined): boolean {
  return !!name && !/to be confirmed|\btbc\b|\btba\b/i.test(name);
}

export interface MatchFacts {
  id: string;
  status: string;
  scheduledAt: string;
  venueName: string | null;
  primary: string | null;
  backup: string | null;
  prepDone: boolean;
  home: { name: string; lineup: LineupState; provisional: number };
  away: { name: string; lineup: LineupState; provisional: number };
  override: boolean;
  officials: number;
  events: number;
  unnamedGoals: number;
  report: { href: string; published: boolean } | null;
  featured: boolean;
}

export interface Step {
  key: "fixture" | "operators" | "lineups" | "officials" | "homepage" | "kickoff" | "result" | "live" | "verify" | "report";
  title: string;
  state: StepState;
  detail: string;
  href: string;
  cta: string;
}

const LIVE = new Set(["1H", "HT", "2H"]);
const CLOSED = new Set(["CANCELLED", "POSTPONED", "ABANDONED"]);

export function lineupReady(f: Pick<MatchFacts, "home" | "away" | "override">): boolean {
  return f.override || (f.home.lineup === "CONFIRMED" && f.away.lineup === "CONFIRMED");
}

/** What still stops the operator starting the match (scheduled matches only). */
export function kickoffBlockers(f: MatchFacts): string[] {
  if (f.status !== "SCHEDULED") return [];
  const out: string[] = [];
  if (!f.primary) out.push("Assign a primary operator");
  if (!f.override) {
    for (const side of [f.home, f.away]) {
      if (side.lineup !== "CONFIRMED") out.push(`${side.name} line-up ${side.lineup === "DRAFT" ? "is a draft: confirm it" : "is missing"}`);
    }
  }
  return out;
}

function lineupLabel(s: MatchFacts["home"]): string {
  return `${s.name}: ${s.lineup === "CONFIRMED" ? "confirmed" : s.lineup === "DRAFT" ? "draft" : "not started"}`;
}

/** The ordered checklist for one match. Every step links to the exact page that fixes it. */
export function matchdaySteps(f: MatchFacts, now: number): Step[] {
  const m = `/admin/matches/${f.id}`;
  const scheduled = f.status === "SCHEDULED";
  const live = LIVE.has(f.status);
  const ft = f.status === "FT";
  const closed = CLOSED.has(f.status);
  const venueOk = venueConfirmed(f.venueName);
  const kickoffPassed = Date.parse(f.scheduledAt) < now;
  const provisional = f.home.provisional + f.away.provisional;

  const steps: Step[] = [
    {
      key: "fixture",
      title: "Fixture details",
      state: venueOk ? "done" : scheduled ? "todo" : "na",
      detail: venueOk ? `Venue: ${f.venueName}` : "Venue is not confirmed yet.",
      href: `${m}#fixture`,
      cta: scheduled ? "Edit fixture" : "Open match",
    },
    {
      key: "operators",
      title: "Operator",
      state: f.primary ? "done" : scheduled || live ? "todo" : "na",
      detail: f.primary
        ? `Primary: ${f.primary}${f.backup ? ` · Backup: ${f.backup}` : ""}${f.prepDone ? " · prep checks done" : ""}`
        : "No primary operator. The match cannot be started without one.",
      href: `/admin/matchday?m=${f.id}#operators`,
      cta: f.primary ? "Change" : "Assign",
    },
    {
      key: "lineups",
      title: "Line-ups",
      state: lineupReady(f) ? (provisional > 0 ? "warn" : "done") : scheduled ? "todo" : "na",
      detail: f.override
        ? "Emergency kick-off override is active."
        : `${lineupLabel(f.home)} · ${lineupLabel(f.away)}${provisional > 0 ? ` · ${provisional} provisional player${provisional === 1 ? "" : "s"}` : ""}`,
      href: f.home.lineup !== "CONFIRMED" || f.away.lineup === "CONFIRMED" ? `${m}/lineup/home` : `${m}/lineup/away`,
      cta: lineupReady(f) ? "Review" : "Prepare",
    },
    {
      key: "officials",
      title: "Match officials (optional)",
      state: f.officials > 0 ? "done" : "na",
      detail: f.officials > 0 ? `${f.officials} named` : "Not named. Optional; shown on the public match page.",
      href: `${m}#officials`,
      cta: "Edit",
    },
  ];

  if (scheduled) {
    steps.push({
      key: "homepage",
      title: "Homepage countdown (optional)",
      state: f.featured ? "done" : "na",
      detail: f.featured ? "This match is on the homepage banner." : "Not featured.",
      href: `${m}#homepage`,
      cta: f.featured ? "Edit" : "Feature",
    });
    const blockers = kickoffBlockers(f);
    steps.push({
      key: "kickoff",
      title: "Ready for kick-off",
      state: blockers.length === 0 ? "done" : "todo",
      detail:
        blockers.length === 0
          ? "Everything required is in place. The operator starts the match from the console."
          : `${kickoffPassed ? "Kick-off time has passed. " : ""}Still needed: ${blockers.join("; ")}.`,
      href: blockers.length === 0 ? `${m}#operators` : !f.primary ? `/admin/matchday?m=${f.id}#operators` : steps[2].href,
      cta: blockers.length === 0 ? "View" : "Fix",
    });
    if (kickoffPassed && f.events === 0) {
      steps.push({
        key: "result",
        title: "Result not entered",
        state: "todo",
        detail: "Not run on the live console? Enter the result or walkover on the match page, or mark it postponed.",
        href: `${m}#result`,
        cta: "Enter result",
      });
    }
  }

  if (live) {
    steps.push({ key: "live", title: "Live", state: "warn", detail: "The match is in progress.", href: "/admin/live", cta: "Live monitor" });
  }

  if (ft || live || f.status === "ABANDONED") {
    const issues: string[] = [];
    if (f.unnamedGoals > 0) issues.push(`${f.unnamedGoals} goal${f.unnamedGoals === 1 ? "" : "s"} without a scorer`);
    if (provisional > 0) issues.push(`${provisional} provisional player${provisional === 1 ? "" : "s"} in the line-ups`);
    steps.push({
      key: "verify",
      title: "Verify the result",
      state: live ? "na" : issues.length ? "warn" : "done",
      detail: live ? "Available after full-time." : issues.length ? `Check: ${issues.join("; ")}.` : `${f.events} event${f.events === 1 ? "" : "s"} recorded; nothing missing.`,
      href: `${m}#events`,
      cta: "Events",
    });
  }

  if (ft) {
    steps.push({
      key: "report",
      title: "Match report",
      state: f.report?.published ? "done" : f.report ? "warn" : "todo",
      detail: f.report ? (f.report.published ? "Published." : "Draft saved: check, add photos and publish.") : "No report yet. Build a draft from the official record.",
      href: f.report?.href ?? `/admin/matchday?m=${f.id}#report`,
      cta: f.report ? "Open" : "Create draft",
    });
  }

  if (closed && f.status !== "ABANDONED") {
    return steps.filter((s) => s.key === "fixture" || s.key === "officials");
  }
  return steps;
}

/** One compact progress figure for lists: required steps done / required steps. */
export function progress(steps: Step[]): { done: number; total: number } {
  const req = steps.filter((s) => s.state !== "na");
  return { done: req.filter((s) => s.state === "done").length, total: req.length };
}

/* ── Dashboard tasks ─────────────────────────────────────────────────────── */

export interface TaskItem {
  title: string;
  detail: string;
  href: string;
}

export interface TaskGroup {
  key: string;
  label: string;
  severity: "high" | "medium" | "low";
  items: TaskItem[];
}

export interface UpcomingFacts {
  id: string;
  label: string;
  competition: string;
  scheduledAt: string;
  primary: boolean;
  homeLineup: boolean;
  awayLineup: boolean;
  homeName: string;
  awayName: string;
  venueName: string | null;
}

export interface TaskInput {
  now: number;
  upcoming: UpcomingFacts[];
  stale: { id: string; label: string }[];
  unnamed: { match_id: string; label: string; n: number }[];
  finishedWithoutReport: { id: string; label: string; scheduledAt: string }[];
  newsDrafts: { id: string; title: string; updatedAt: string }[];
  /** Media Centre submissions waiting for an editor. */
  mediaQueue?: number;
  formatTime: (iso: string) => string;
}

const SOON_MS = 3 * 3600_000;

/**
 * Groups everything that needs an admin into actionable lists, most urgent
 * first. Empty groups are dropped. Each item links to the exact fix page.
 */
export function buildTasks(i: TaskInput): TaskGroup[] {
  const soon = i.upcoming.filter((m) => Date.parse(m.scheduledAt) - i.now <= SOON_MS);
  const g: TaskGroup[] = [
    {
      key: "no-result",
      label: "Past fixtures without a result",
      severity: "high",
      items: i.stale.map((m) => ({ title: m.label, detail: "Enter the result, or mark it postponed / cancelled.", href: `/admin/matches/${m.id}#result` })),
    },
    {
      key: "soon",
      label: "Kick-off within 3 hours, not ready",
      severity: "high",
      items: soon
        .filter((m) => !m.primary || !m.homeLineup || !m.awayLineup)
        .map((m) => ({
          title: m.label,
          detail: [!m.primary && "no operator", !m.homeLineup && `${m.homeName} line-up`, !m.awayLineup && `${m.awayName} line-up`].filter(Boolean).join(" · "),
          href: `/admin/matchday?m=${m.id}`,
        })),
    },
    {
      key: "operator",
      label: "Upcoming matches without an operator",
      severity: "medium",
      items: i.upcoming
        .filter((m) => !m.primary)
        .map((m) => ({ title: m.label, detail: `${m.competition} · ${i.formatTime(m.scheduledAt)}`, href: `/admin/matchday?m=${m.id}#operators` })),
    },
    {
      key: "lineup",
      label: "Line-ups to prepare",
      severity: "medium",
      items: i.upcoming.flatMap((m) =>
        (
          [
            ["home", m.homeLineup, m.homeName],
            ["away", m.awayLineup, m.awayName],
          ] as const
        )
          .filter(([, ok]) => !ok)
          .map(([side, , name]) => ({ title: `${name} — ${m.label}`, detail: `${m.competition} · ${i.formatTime(m.scheduledAt)}`, href: `/admin/matches/${m.id}/lineup/${side}` })),
      ),
    },
    {
      key: "venue",
      label: "Venue not confirmed",
      severity: "low",
      items: i.upcoming
        .filter((m) => !venueConfirmed(m.venueName))
        .map((m) => ({ title: m.label, detail: i.formatTime(m.scheduledAt), href: `/admin/matches/${m.id}#fixture` })),
    },
    {
      key: "verify",
      label: "Results to verify (goals without a scorer)",
      severity: "medium",
      items: i.unnamed.map((u) => ({ title: u.label, detail: `${u.n} goal${u.n === 1 ? "" : "s"} without a scorer`, href: `/admin/matches/${u.match_id}#events` })),
    },
    {
      key: "report",
      label: "Results without a match report",
      severity: "low",
      items: i.finishedWithoutReport.map((m) => ({ title: m.label, detail: `Played ${i.formatTime(m.scheduledAt)}`, href: `/admin/matchday?m=${m.id}#report` })),
    },
    {
      key: "media",
      label: "Media submissions to review",
      severity: "medium",
      items: i.mediaQueue ? [{ title: `${i.mediaQueue} submission${i.mediaQueue === 1 ? "" : "s"} waiting`, detail: "Photos, videos and stories from team media representatives.", href: "/admin/media" }] : [],
    },
    {
      key: "news",
      label: "News drafts awaiting publication",
      severity: "low",
      items: i.newsDrafts.map((n) => ({ title: n.title || "Untitled draft", detail: `Last edited ${i.formatTime(n.updatedAt)}`, href: `/admin/news/${n.id}` })),
    },
  ];
  return g.filter((x) => x.items.length > 0);
}

/** Free-text match search used by the control centre list (team, competition, round). */
export function matchesQuery(q: string, hay: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const h = hay.toLowerCase();
  return words.every((w) => h.includes(w));
}
