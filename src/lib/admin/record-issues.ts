/**
 * Match records needing attention: plain rules over the official record, no AI.
 * Pure, unit-tested (tests/graphics.test.ts). It only points at problems; an
 * administrator corrects them in the match forms. A gap the match note explains
 * ("scorers were not reported") is shown as a known gap, not as an error.
 */
import { readNote } from "../match-note.ts";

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
  /** Goals that stand (not voided), by the side they count for. PLACEHOLDER: credited to a stand-in such as "Team Player 4". */
  goals: { side: "home" | "away"; scorer: "NAMED" | "PLACEHOLDER" | "NONE" }[];
  lineups: { home: boolean; away: boolean };
  /** An administrator allowed kick-off without line-ups. */
  override: boolean;
  /** Postponed or abandoned, and the same two teams have a later fixture or result. */
  replaced: boolean;
  venueConfirmed: boolean;
  round: string | null;
  report: "PUBLISHED" | "DRAFT" | null;
}

export const ISSUE_KINDS = {
  result: "No result",
  score: "Goals and score differ",
  scorer: "Scorer missing",
  attribution: "Scorer to confirm",
  lineup: "Line-up missing",
  fixture: "Fixture details",
  decision: "Decision needed",
  report: "Match report",
} as const;
export type IssueKind = keyof typeof ISSUE_KINDS;

export const SEVERITIES = {
  high: { label: "Urgent", hint: "The result or table is wrong or missing" },
  medium: { label: "Should be fixed", hint: "Fans see a gap" },
  low: { label: "Known gap or optional", hint: "Explained in the match note, or nice to have" },
} as const;
export type Severity = keyof typeof SEVERITIES;

export interface RecordIssue {
  kind: IssueKind;
  severity: Severity;
  text: string;
  href: string;
  action: string;
}

const HOUR = 3600_000;
/** A match is expected to be over, and its result entered, this long after kick-off. */
const RESULT_DUE = 3 * HOUR;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const live = (s: RecordStatus) => s === "1H" || s === "HT" || s === "2H";
const midnight = (at: string) => new Date(Date.parse(at) + HOUR).toISOString().slice(11, 16) === "00:00";

export function recordIssues(m: RecordMatch, now: number): RecordIssue[] {
  const page = `/admin/matches/${m.id}`;
  const age = now - Date.parse(m.at);
  const out: RecordIssue[] = [];
  const add = (kind: IssueKind, severity: Severity, text: string, href: string, action: string) => out.push({ kind, severity, text, href, action });

  if (m.status === "SCHEDULED") {
    if (age > RESULT_DUE) {
      const days = Math.floor(age / (24 * HOUR));
      add("result", days ? "high" : "medium", days ? `Was due ${plural(days, "day")} ago, and no result is recorded. If it was not played, postpone or cancel it.` : "The match should be over. Enter the result when you have it.", `${page}#result`, "Enter result");
    } else if (age < 0) {
      if (!m.venueConfirmed) add("fixture", "medium", "The venue is not confirmed.", `${page}#fixture`, "Edit fixture");
      if (!m.round?.trim()) add("fixture", "low", "The round or matchday is not set.", `${page}#fixture`, "Edit fixture");
      if (midnight(m.at)) add("fixture", "medium", "Kick-off is set to midnight. Check the time.", `${page}#fixture`, "Edit fixture");
    }
  }
  if (live(m.status) && age > 5 * HOUR) add("result", "high", "Still marked as being played. Finish the match to confirm the result.", page, "Open match");
  if (m.status === "POSTPONED" && !m.replaced) add("fixture", "medium", "Postponed, and no new date is set.", page, "Set new date");
  if (m.status === "ABANDONED" && !m.replaced) add("decision", "medium", "Abandoned. Record what the organisers decided: replay, walkover or result.", page, "Open match");

  if (m.status === "FT") {
    const note = readNote(m.statusNote);
    if (!note.walkover) {
      const logged = { home: 0, away: 0 };
      for (const g of m.goals) logged[g.side]++;
      const extra = (["home", "away"] as const).filter((s) => logged[s] > m.score[s]);
      const short = (["home", "away"] as const).filter((s) => logged[s] < m.score[s]);
      for (const s of extra) add("score", "high", `${m[s]}: the score says ${m.score[s]}, but ${plural(logged[s], "goal")} are recorded.`, `${page}#events`, "Check events");
      for (const s of short) {
        const gap = m.score[s] - logged[s];
        if (note.scorersUnknown) add("scorer", "low", `${m[s]}: ${plural(gap, "goal")} not recorded. The match note says the scorers were not reported.`, `${page}#events`, "Add if known");
        else add("score", "high", `${m[s]}: the score says ${m.score[s]}, but ${logged[s] ? `only ${plural(logged[s], "goal")}` : "no goal"} ${logged[s] === 1 || !logged[s] ? "is" : "are"} recorded.`, `${page}#events`, "Check events");
      }
      const none = m.goals.filter((g) => g.scorer === "NONE").length;
      if (none) add("scorer", note.scorersUnknown ? "low" : "medium", `${plural(none, "goal")} without a named scorer.${note.scorersUnknown ? " The match note says the scorers were not reported." : ""}`, `${page}#events`, note.scorersUnknown ? "Add if known" : "Name scorers");
      const stand = m.goals.filter((g) => g.scorer === "PLACEHOLDER").length;
      if (stand) add("attribution", "medium", `${plural(stand, "goal")} credited to a stand-in player. Choose the real scorer.`, `${page}#events`, "Confirm scorer");
      if (!note.reported && !m.override) {
        for (const s of ["home", "away"] as const) if (!m.lineups[s]) add("lineup", "medium", `No confirmed line-up for ${m[s]}.`, `${page}/lineup/${s}`, "Add line-up");
      }
    }
    if (m.report === "DRAFT") add("report", "low", "The match report is still a draft.", `${page}/content`, "Finish report");
    else if (!m.report) add("report", "low", "No match report yet.", `${page}/content`, "Prepare content");
  }
  return out;
}

export interface RecordField {
  label: string;
  /** gap: missing, but the note explains why, so it is not counted. */
  state: "done" | "missing" | "gap";
}

/** Required fields that are in the record, for "5 of 6 complete". Null when nothing is expected. */
export function completion(m: RecordMatch, now: number): { done: number; total: number; fields: RecordField[] } | null {
  if (m.status === "CANCELLED" || ((m.status === "POSTPONED" || m.status === "ABANDONED") && m.replaced)) return null;
  const issues = recordIssues(m, now);
  const state = (...kinds: IssueKind[]): RecordField["state"] => {
    const own = issues.filter((i) => kinds.includes(i.kind));
    return !own.length ? "done" : own.every((i) => i.severity === "low") ? "gap" : "missing";
  };
  const note = readNote(m.statusNote);
  const fields: RecordField[] = [
    { label: "Date and time", state: m.status === "POSTPONED" || (m.status === "SCHEDULED" && midnight(m.at)) ? "missing" : "done" },
    { label: "Venue", state: m.venueConfirmed ? "done" : "missing" },
  ];
  const due = m.status === "FT" || m.status === "ABANDONED" || live(m.status) || now - Date.parse(m.at) > RESULT_DUE;
  if (due && m.status !== "POSTPONED") fields.push({ label: m.status === "ABANDONED" ? "Organisers' decision" : "Result", state: m.status === "FT" && state("score") === "done" ? "done" : m.status === "ABANDONED" || state("result", "score") === "missing" ? "missing" : "done" });
  if (m.status === "FT" && !note.walkover) {
    if (m.score.home + m.score.away > 0) fields.push({ label: "Scorers", state: state("scorer", "attribution") });
    if (!note.reported && !m.override) fields.push({ label: "Line-ups", state: state("lineup") });
  }
  const counted = fields.filter((f) => f.state !== "gap");
  return { done: counted.filter((f) => f.state === "done").length, total: counted.length, fields };
}

const RANK = { high: 0, medium: 1, low: 2 } as const;

/** Matches with something to fix: past ones newest first, then upcoming ones soonest first; the most serious point first. */
export function reviewRecords(matches: RecordMatch[], now: number, f: { kind?: IssueKind; severity?: Severity } = {}) {
  const all = matches
    .map((match) => ({ match, issues: recordIssues(match, now).sort((a, b) => RANK[a.severity] - RANK[b.severity]) }))
    .filter((x) => x.issues.length)
    .sort((a, b) => {
      const [x, y] = [Date.parse(a.match.at), Date.parse(b.match.at)];
      return x > now !== y > now ? (x > now ? 1 : -1) : x > now ? x - y : y - x;
    });
  const count = (t: (i: RecordIssue) => boolean) => all.filter((x) => x.issues.some(t)).length;
  const counts = Object.fromEntries((Object.keys(ISSUE_KINDS) as IssueKind[]).map((k) => [k, count((i) => i.kind === k)])) as Record<IssueKind, number>;
  const severities = Object.fromEntries((Object.keys(SEVERITIES) as Severity[]).map((s) => [s, count((i) => i.severity === s)])) as Record<Severity, number>;
  const rows = all.flatMap((x) => {
    const issues = x.issues.filter((i) => (!f.kind || i.kind === f.kind) && (!f.severity || i.severity === f.severity));
    return issues.length ? [{ ...x, issues }] : [];
  });
  return { counts, severities, rows };
}
