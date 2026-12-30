/**
 * "Ask EKSU Sports Hub": works out what a question typed into Search wants.
 * Pure and AI-free (tests/ask.test.ts). The answer always comes from the same
 * public records as the rest of the site, so a wrong score cannot be made up,
 * it costs nothing, and nothing a visitor types leaves the site. See docs/AI.md.
 */
import { matchName, type Named } from "./name-match.ts";
import type { Competition, Team } from "./types.ts";

export type QuestionKind = "next" | "last" | "scorers" | "today" | "tomorrow" | "live" | "table" | "groups" | "topscorer" | "highlights";
export type Question =
  | { kind: "player"; name: string }
  | {
      kind: QuestionKind;
      teamId: string | null;
      competitionId: string | null;
      /** The name asked about, when no single team or competition fits it. */
      unknown: string | null;
      nearTeams: string[];
      nearCompetitions: string[];
    };

// Order matters: "who scored in their last match" is about scorers, not the last match.
const KINDS: [QuestionKind, RegExp][] = [
  ["topscorer", /\b(top|highest|leading|best)\s+(goal\s*)?scorers?\b|\bgolden boot\b|\bmost goals\b/],
  ["scorers", /\bwho\s+(has\s+)?(scored|netted)\b|\b(goal\s*)?scorers?\b/],
  ["highlights", /\bhighlights?\b|\bvideos?\b/],
  ["groups", /\bgroups?\b|\bdraw\b/],
  ["table", /\b(table|standings?|log|leading|leaders?|top of|first place)\b/],
  ["live", /\blive\b|\bright now\b|\bcurrently\b|\bplaying now\b/],
  ["last", /\bwho\s+did\b.*\b(play|face|beat)\b/],
  ["next", /\bwho\b.*\b(plays?|playing|faces?|facing)\b|\bopponents?\b|\bnext\b|\bupcoming\b|\bwhen\b|\bfixtures?\b/],
  ["last", /\blast\b|\blatest\b|\bprevious\b|\brecent\b|\bresults?\b|\bscores?\b|\bdid\b.*\b(win|won|lose|draw|play)\b/],
  ["today", /\btoday\b|\btonight\b/],
  ["tomorrow", /\btomorrow\b/],
];

const NOISE = new Set(
  "who what whats when whens where which how is are was were do does did will has have had can could i we me my you please show tell give see watch find get about the a an of in on at for to and or their his her its it them they this that there s scored score scores scorer scorers goal goals top highest leading leader leaders best most golden boot table tables standing standings log first place group groups draw next upcoming last latest previous recent result results match matches game games fixture fixtures play plays playing played win won lose lost today tonight tomorrow live right now currently happening face faces facing beat against opponent opponents highlight highlights video videos time kick off kickoff".split(" "),
);
const FRIENDLY = /friendl|novelty|exhibition|charity match/i;

const named = (x: Team | Competition): Named => ({ id: x.id, name: x.name, short_name: x.shortName, code: "code" in x ? x.code : undefined });

export function readQuestion(q: string, teams: Team[], competitions: Competition[]): Question | null {
  const s = q.toLowerCase().replace(/[’']s\b/g, " ").replace(/[^\p{L}\p{N}\s&-]/gu, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  const about = s.match(/^(?:please )?(?:tell me about|who is|who s) (.+)$/);
  let kind = KINDS.find(([, re]) => re.test(s))?.[0];
  if (!kind) return about ? { kind: "player", name: about[1].replace(/^(?:player|the) /, "") } : null;
  // "Next" with a day named means that day.
  if (kind === "next" && /\btoday\b/.test(s)) kind = "today";
  if (kind === "next" && /\btomorrow\b/.test(s)) kind = "tomorrow";

  const words = s.split(" ");
  const rest = words.filter((w) => !NOISE.has(w)).join(" ");
  // One or two plain words ("results", "live fc") are ordinary searches unless a real question word is there.
  const league = rest.replace(/\b(teams?|players?)\b/g, "").trim();
  const out = { kind, teamId: null as string | null, competitionId: null as string | null, unknown: null as string | null, nearTeams: [] as string[], nearCompetitions: [] as string[] };
  if (!league || league === "eksu" || /^(league|cup|competition)s?$/.test(league)) return out;

  const comps = competitions.filter((c) => !FRIENDLY.test(c.name)).map(named);
  const t = matchName(league, teams.map(named));
  const c = matchName(league, comps);
  // Tables, groups and top scorers belong to competitions; the rest is usually about a team.
  const compFirst = kind === "table" || kind === "groups" || kind === "topscorer" || /\b(league|cup|championship)\b/.test(league);
  if (compFirst && c.id) out.competitionId = c.id;
  else if (t.id) out.teamId = t.id;
  else if (c.id) out.competitionId = c.id;
  else {
    out.unknown = league;
    out.nearTeams = t.near;
    out.nearCompetitions = c.near;
  }
  return out;
}
