/**
 * Messages that ask organisers for missing results and scorers, and the reader
 * for the scorers reply. Pure, tested (tests/ask-text.test.ts). A reply only fills
 * in the form: a name is used when it fits exactly one player, never the closest one.
 * Only published facts go in a message: teams, dates, scores. No player names.
 */
import { norm } from "../name-match.ts";
import type { PendingResult } from "./results-text.ts";
import type { OpenGoal, OpenMatch } from "./scorers.ts";
import { formatWatDateTime } from "./time.ts";

/** Longer messages are hard to answer and may not open in WhatsApp. */
export const ASK_MAX = 20;
export const SCORERS_TEXT_MAX = 12000;

/** "Sat 26 Dec" */
const day = (iso: string) => formatWatDateTime(iso).split(" ").slice(0, 3).join(" ");
const about = (rows: { competition: string }[]) => {
  const names = [...new Set(rows.map((r) => r.competition))];
  return names.length === 1 ? ` (${names[0]})` : "";
};

/** A fixture that was probably moved and played later is not asked for: a second answer would count twice. */
export const toAsk = (rows: PendingResult[]) => rows.filter((r) => !r.played);

export function resultsRequest(all: PendingResult[]): string {
  const rows = toAsk(all).slice(0, ASK_MAX).sort((a, b) => a.at.localeCompare(b.at));
  const days = [...new Set(rows.map((r) => day(r.at)))];
  return [
    `Hello. EKSU Sports Hub is missing these results${about(rows)}. Please replace each ? with the goals and send this message back. If a match was not played, write “not played” after it. Leave the ? if you are not sure.`,
    ...days.map((d) => [d, ...rows.filter((r) => day(r.at) === d).map((r) => `${r.home.name} ? - ? ${r.away.name}`)].join("\n")),
  ].join("\n\n");
}

const KIND: Record<OpenGoal["kind"], string> = { GOAL: "goal", PENALTY_GOAL: "penalty", OWN_GOAL: "own goal" };
const heading = (m: OpenMatch) => `${m.home.name} ${m.score.home}-${m.score.away} ${m.away.name}, ${day(m.at)}`;
/** 90' is what a goal gets when only the final score was reported, so it is not shown. */
const label = (m: OpenMatch, g: OpenGoal) => `${m[g.side].name} ${KIND[g.kind]}${g.minute === "90'" ? "" : ` ${g.minute}`}`;

export function scorersRequest(all: OpenMatch[]): string {
  const rows = all.slice(0, ASK_MAX).sort((a, b) => a.at.localeCompare(b.at));
  return [
    `Hello. EKSU Sports Hub is missing the scorers of these goals${about(rows)}. Please replace each ? with the player's full name and send this message back. Leave the ? if you are not sure.`,
    ...rows.map((m) => [heading(m), ...m.goals.map((g) => `${label(m, g)}: ?`)].join("\n")),
  ].join("\n\n");
}

export interface ReadScorers {
  /** Player by goal id. */
  picks: Record<string, string>;
  unread: { line: string; why: string }[];
}

const clean = (s: string) => s.replace(/[*_~]/g, "").replace(/\p{Extended_Pictographic}|[\u200d\ufe0f]/gu, "").replace(/\s+/g, " ").trim();
const BLANK = /^(?:not known|unknown|not sure|dont know|i dont know|nil|none)?$/;

export function readScorers(text: string, matches: OpenMatch[]): ReadScorers {
  const out: ReadScorers = { picks: {}, unread: [] };
  let here: OpenMatch | null = null;
  const used = new Set<string>();
  const read = new Set<string>();
  for (const raw of text.slice(0, SCORERS_TEXT_MAX).split(/\r?\n/)) {
    const line = clean(raw);
    if (!line) continue;
    const no = (why: string) => out.unread.push({ line, why });
    const cut = line.indexOf(":");
    if (cut < 0) {
      const found = matches.filter((m) => norm(heading(m)) === norm(line));
      if (found.length === 1 && !read.has(found[0].id)) {
        here = found[0];
        read.add(here.id);
      } else if (found.length || /\d\s*[-–—]\s*\d/.test(line)) {
        // Another match starts here: the lines under it must not go to the one before.
        here = null;
        no(found.length > 1 ? "Two matches have this heading. Choose the scorers below." : found.length ? "This match is in the message twice. Only the first is used." : "No match waiting for scorers has this heading.");
      }
      continue;
    }
    const what = norm(line.slice(0, cut));
    if (!/\b(?:goal|penalty)\b/.test(what)) continue;
    const written = norm(line.slice(cut + 1));
    if (!here) {
      if (!BLANK.test(written)) no("The match heading above this goal was not recognised.");
      continue;
    }
    const m: OpenMatch = here;
    const goal = m.goals.find((g) => !used.has(g.id) && norm(label(m, g)) === what);
    if (!goal) {
      if (!BLANK.test(written)) no("This match has no such goal waiting for a scorer.");
      continue;
    }
    used.add(goal.id);
    if (BLANK.test(written)) continue;
    const words = written.split(" ").filter((w) => !/^\d+$/.test(w));
    const numbers = written.split(" ").filter((w) => /^\d+$/.test(w)).map(Number);
    const squad = m.players[goal.side];
    const exact = squad.filter((p) => norm(p.name) === words.join(" "));
    const fits = exact.length ? exact : squad.filter((p) => words.every((w) => norm(p.name).split(" ").includes(w)));
    if (!words.join("").length) no("Only a number was given. Write the name.");
    else if (!fits.length) no(`No player of ${m[goal.side].name} for this match has this name.`);
    else if (fits.length > 1) no("More than one player has this name.");
    else if (numbers.some((n) => n !== fits[0].shirt)) no(`${fits[0].name} has number ${fits[0].shirt} here. Check who it was.`);
    else out.picks[goal.id] = fits[0].id;
  }
  return out;
}
