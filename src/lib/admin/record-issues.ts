/**
 * Match records needing attention: plain rules over the official record, no AI.
 * Pure, unit-tested (tests/graphics.test.ts). It only points at problems; an
 * administrator corrects them in the match forms.
 */
export type RecordStatus = "SCHEDULED" | "1H" | "HT" | "2H" | "FT" | "POSTPONED" | "CANCELLED" | "ABANDONED";

export interface RecordMatch {
  id: string;
  label: string;
  home: string;
  away: string;
  competition: string;
  at: string;
  status: RecordStatus;
  statusNote: string | null;
  score: { home: number; away: number };
  /** Goals that stand (not voided), by the side they count for. */
  goals: { side: "home" | "away"; named: boolean }[];
  lineups: { home: boolean; away: boolean };
  venueConfirmed: boolean;
  round: string | null;
  report: "PUBLISHED" | "DRAFT" | null;
}

export const ISSUE_KINDS = {
  result: { label: "No result", severity: "high" },
  score: { label: "Goals and score differ", severity: "high" },
  scorer: { label: "Goal without a scorer", severity: "medium" },
  lineup: { label: "Line-up missing", severity: "medium" },
  fixture: { label: "Fixture details missing", severity: "medium" },
  report: { label: "Match report", severity: "low" },
} as const;
export type IssueKind = keyof typeof ISSUE_KINDS;
export interface RecordIssue {
  kind: IssueKind;
  text: string;
  href: string;
  action: string;
}

const HOUR = 3600_000;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function recordIssues(m: RecordMatch, now: number): RecordIssue[] {
  const page = `/admin/matches/${m.id}`;
  const age = now - Date.parse(m.at);
  const out: RecordIssue[] = [];
  const add = (kind: IssueKind, text: string, href: string, action: string) => out.push({ kind, text, href, action });

  if (m.status === "SCHEDULED") {
    if (age > 3 * HOUR) add("result", "Kick-off has passed and no result is recorded.", `${page}#result`, "Enter result");
    else {
      if (!m.venueConfirmed) add("fixture", "The venue is not confirmed.", `${page}#fixture`, "Edit fixture");
      if (!m.round?.trim()) add("fixture", "The round or matchday is not set.", `${page}#fixture`, "Edit fixture");
      if (new Date(Date.parse(m.at) + HOUR).toISOString().slice(11, 16) === "00:00") add("fixture", "Kick-off is set to midnight. Check the time.", `${page}#fixture`, "Edit fixture");
    }
  }
  if ((m.status === "1H" || m.status === "HT" || m.status === "2H") && age > 5 * HOUR) add("result", "Still marked as being played. Finish the match to confirm the result.", page, "Open match");
  if (m.status === "POSTPONED" && age > 0) add("fixture", "Postponed, and the new date is not set.", page, "Set new date");

  if (m.status === "FT") {
    const note = m.statusNote ?? "";
    const walkover = /^walkover\b/i.test(note);
    if (!walkover) {
      for (const side of ["home", "away"] as const) {
        const logged = m.goals.filter((g) => g.side === side).length;
        if (logged !== m.score[side]) add("score", `${m[side]}: the score says ${m.score[side]}, but ${plural(logged, "goal")} ${logged === 1 ? "is" : "are"} recorded.`, `${page}#events`, "Check events");
      }
      const unnamed = m.goals.filter((g) => !g.named).length;
      if (unnamed) add("scorer", `${plural(unnamed, "goal")} without a named scorer.`, `${page}#events`, "Name scorers");
      // Line-ups are required when a match runs on the live console, not when a result is typed in afterwards.
      if (!/^result entered by admin/i.test(note)) {
        for (const side of ["home", "away"] as const) if (!m.lineups[side]) add("lineup", `No confirmed line-up for ${m[side]}.`, `${page}/lineup/${side}`, "Add line-up");
      }
    }
    if (m.report === "DRAFT") add("report", "The match report is still a draft.", `${page}/content`, "Finish report");
    else if (!m.report) add("report", "No match report yet.", `${page}/content`, "Prepare content");
  }
  return out;
}

const RANK = { high: 0, medium: 1, low: 2 } as const;

/** Matches with something to fix: past ones newest first, then upcoming ones soonest first; the most serious point first within a match. */
export function reviewRecords(matches: RecordMatch[], now: number, kind?: IssueKind) {
  const all = matches
    .map((match) => ({ match, issues: recordIssues(match, now).sort((a, b) => RANK[ISSUE_KINDS[a.kind].severity] - RANK[ISSUE_KINDS[b.kind].severity]) }))
    .filter((x) => x.issues.length)
    .sort((a, b) => {
      const [x, y] = [Date.parse(a.match.at), Date.parse(b.match.at)];
      return x > now !== y > now ? (x > now ? 1 : -1) : x > now ? x - y : y - x;
    });
  const counts = Object.fromEntries((Object.keys(ISSUE_KINDS) as IssueKind[]).map((k) => [k, all.filter((x) => x.issues.some((i) => i.kind === k)).length])) as Record<IssueKind, number>;
  return { counts, rows: kind ? all.flatMap((x) => { const issues = x.issues.filter((i) => i.kind === kind); return issues.length ? [{ ...x, issues }] : []; }) : all };
}
