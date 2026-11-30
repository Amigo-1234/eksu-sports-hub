/**
 * Editable story drafts built only from the match record (teams, score,
 * events, form). No quotes, opinions or details that are not in the data:
 * the admin reviews, edits and publishes. Pure: unit-tested.
 */
export type TemplateKind = "report" | "preview";

export interface TemplateEvent {
  type: string;
  side: "home" | "away";
  minute: number;
  addedTime?: number;
  player: string | null;
}

export interface TemplateMatch {
  home: string;
  away: string;
  competition: string;
  round: string;
  kickoffAt: string;
  venue: string | null;
  status: string;
  score: { home: number; away: number } | null;
  halfTime?: { home: number; away: number } | null;
  events: TemplateEvent[];
  /** Most recent first: "W" | "D" | "L". */
  homeForm?: string[];
  awayForm?: string[];
  /** Earlier meetings, most recent first. */
  meetings?: { home: string; away: string; score: { home: number; away: number }; date: string }[];
}

export interface Draft {
  title: string;
  summary: string;
  body: string;
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" });
const min = (e: TemplateEvent) => (e.addedTime ? `${e.minute}+${e.addedTime}'` : `${e.minute}'`);
const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const GOALS = ["GOAL", "PENALTY_GOAL", "OWN_GOAL"];

/** Goals credited to a side, in order, as "Name 12'", "Name 30' (pen)", "Name 55' (og)". */
function goalLines(m: TemplateMatch, side: "home" | "away"): string[] {
  return m.events
    .filter((e) => GOALS.includes(e.type) && (e.type === "OWN_GOAL" ? e.side !== side : e.side === side))
    .sort((a, b) => a.minute - b.minute || (a.addedTime ?? 0) - (b.addedTime ?? 0))
    .map((e) =>
      e.type === "OWN_GOAL"
        ? `an own goal by ${e.player ?? "an unidentified player"} ${min(e)}`
        : `${e.player ?? "an unidentified player"} ${min(e)}${e.type === "PENALTY_GOAL" ? " (pen)" : ""}`,
    );
}

function formLine(team: string, form: string[] | undefined): string | null {
  if (!form || form.length === 0) return null;
  const w = form.filter((f) => f === "W").length;
  const d = form.filter((f) => f === "D").length;
  const l = form.filter((f) => f === "L").length;
  return `${team} come into the game with ${w} win${w === 1 ? "" : "s"}, ${d} draw${d === 1 ? "" : "s"} and ${l} defeat${l === 1 ? "" : "s"} in their last ${form.length} recorded match${form.length === 1 ? "" : "es"} (${form.join(" ")}).`;
}

export function matchDraft(kind: TemplateKind, m: TemplateMatch): Draft {
  const when = new Date(m.kickoffAt);
  const where = m.venue ? ` at ${m.venue}` : "";
  const comp = `${m.competition}${m.round && m.round !== m.competition ? ` (${m.round})` : ""}`;

  if (kind === "preview") {
    const paras = [
      `${m.home} face ${m.away} in ${comp} on ${DAY.format(when)}, kick-off ${TIME.format(when)} WAT${where}.`,
      formLine(m.home, m.homeForm),
      formLine(m.away, m.awayForm),
      m.meetings && m.meetings.length > 0
        ? `They have met ${m.meetings.length} time${m.meetings.length === 1 ? "" : "s"} before on record. Most recently: ${m.meetings[0].home} ${m.meetings[0].score.home}–${m.meetings[0].score.away} ${m.meetings[0].away}.`
        : "There is no earlier meeting between the two sides on record.",
      "Follow the match live on EKSU Sports Hub for the score, goals, cards and line-ups.",
    ].filter((p): p is string => !!p);
    return {
      title: `Preview: ${m.home} v ${m.away}`,
      summary: `${m.home} meet ${m.away} in ${m.competition} on ${DAY.format(when)} at ${TIME.format(when)} WAT.`.slice(0, 300),
      body: paras.join("\n\n"),
    };
  }

  const s = m.score ?? { home: 0, away: 0 };
  const result =
    s.home === s.away
      ? `${m.home} and ${m.away} drew ${s.home}–${s.away}`
      : s.home > s.away
        ? `${m.home} beat ${m.away} ${s.home}–${s.away}`
        : `${m.away} beat ${m.home} ${s.away}–${s.home}`;
  const homeGoals = goalLines(m, "home");
  const awayGoals = goalLines(m, "away");
  const cards = m.events.filter((e) => ["YELLOW_CARD", "SECOND_YELLOW", "RED_CARD"].includes(e.type));
  const reds = cards.filter((e) => e.type !== "YELLOW_CARD");
  const paras = [
    `${result} in ${comp} on ${DAY.format(when)}${where}.`,
    m.halfTime ? `It was ${m.halfTime.home}–${m.halfTime.away} at half-time.` : null,
    homeGoals.length ? `Goals for ${m.home}: ${list(homeGoals)}.` : null,
    awayGoals.length ? `Goals for ${m.away}: ${list(awayGoals)}.` : null,
    reds.length
      ? `Sent off: ${list(reds.map((e) => `${e.player ?? "a player"} (${e.side === "home" ? m.home : m.away}, ${min(e)})`))}.`
      : null,
    cards.length - reds.length > 0 ? `The referee showed ${cards.length - reds.length} yellow card${cards.length - reds.length === 1 ? "" : "s"}.` : null,
    "Full timeline, line-ups and match stats are on the match page.",
  ].filter((p): p is string => !!p);
  return {
    title: `${m.home} ${s.home}–${s.away} ${m.away}: full-time`,
    summary: `${result} in ${m.competition}.`.slice(0, 300),
    body: paras.join("\n\n"),
  };
}
