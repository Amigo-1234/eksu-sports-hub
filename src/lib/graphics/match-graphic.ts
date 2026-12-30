/**
 * Match graphics: which designs a match may use, sizes, colours, text fitting
 * and the only words an admin may add. Pure, unit-tested (tests/graphics.test.ts).
 *
 * Teams, score, scorers, date and ground come from MatchFacts and cannot be
 * edited here: a graphic must never show something the record does not say.
 */
import { goalsMissing, scorerLines, shortCompetition, time12, type MatchFacts } from "../ai/content.ts";

export interface GraphicTeam {
  name: string;
  code: string;
  primary: string;
  secondary: string;
  crest: string | null;
}
export interface GraphicMatch {
  id: string;
  facts: MatchFacts;
  home: GraphicTeam;
  away: GraphicTeam;
}

export const SIZES = {
  portrait: { label: "Portrait", hint: "Instagram and Facebook posts", width: 1080, height: 1350 },
  square: { label: "Square", hint: "WhatsApp Channel and profile grids", width: 1080, height: 1080 },
  story: { label: "Story", hint: "WhatsApp Status and Instagram Stories", width: 1080, height: 1920 },
} as const;
export type SizeId = keyof typeof SIZES;

export const TEMPLATES = {
  matchday: { label: "Matchday", hint: "On the day of the match", heading: "Matchday", headings: ["Matchday", "Today's match", "Derby day", "Final day"] },
  fixture: { label: "Upcoming fixture", hint: "To announce a match early", heading: "Next match", headings: ["Next match", "Save the date", "Coming up", "Fixture"] },
  halftime: { label: "Half-time", hint: "The score at the break", heading: "Half-time", headings: [] },
  fulltime: { label: "Full-time result", hint: "Score and scorers", heading: "Full time", headings: [] },
  premium: { label: "Premium final score", hint: "For big matches", heading: "Final score", headings: [] },
} as const;
export type TemplateId = keyof typeof TEMPLATES;

export const THEMES = {
  navy: { label: "Navy", deep: "#050d1f", base: "#0a1a3a", lift: "#16305f" },
  burgundy: { label: "Burgundy", deep: "#1f0610", base: "#430d20", lift: "#6b1a35" },
  black: { label: "Black", deep: "#08090b", base: "#14161a", lift: "#2a2e36" },
} as const;
export type ThemeId = keyof typeof THEMES;
export const GOLD = "#e0b550";

export interface GraphicOptions {
  template: TemplateId;
  size: SizeId;
  theme: ThemeId;
  heading: string;
  subtitle: string;
  showCompetition: boolean;
  showDate: boolean;
  showVenue: boolean;
  showScorers: boolean;
}

/** Designs that are true for this match now, or why there are none. */
export function availableTemplates(m: MatchFacts): { templates: TemplateId[]; why: string | null } {
  switch (m.status) {
    case "SCHEDULED":
      return { templates: ["matchday", "fixture"], why: null };
    case "HALF_TIME":
      return m.halfTime ? { templates: ["halftime"], why: null } : { templates: [], why: "The half-time score is not in the record." };
    case "FULL_TIME":
      return m.score ? { templates: ["fulltime", "premium", ...(m.halfTime ? (["halftime"] as const) : [])], why: null } : { templates: [], why: "The final score is not in the record." };
    case "LIVE":
      return { templates: [], why: "The match is being played. A graphic can be made at half-time and after full time." };
    case "NO_RESULT":
      return { templates: [], why: "Kick-off has passed and no result is recorded. Enter the result first." };
    default:
      return { templates: [], why: `This match is ${m.status.toLowerCase()}, so there is no fixture or result to show. Use an announcement card to tell people.` };
  }
}

export const defaultOptions = (t: TemplateId): GraphicOptions => ({
  template: t, size: "portrait", theme: "navy", heading: TEMPLATES[t].heading, subtitle: "", showCompetition: true, showDate: true, showVenue: true, showScorers: true,
});

export const SUBTITLE_MAX = 60;

/** Cleans the subtitle, and refuses words that belong to the official record. */
export function checkSubtitle(raw: string): { text: string; error: string | null } {
  const text = raw.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "").replace(/\s+/g, " ").trim().slice(0, SUBTITLE_MAX);
  if (/\b\d{1,2}\s*(?:[-–—:.]|to)\s*\d{1,2}\b|\bnil\b|\b\d{1,2}\s?(?:am|pm)\b/i.test(text)) return { text, error: "Scores and times come from the match record. Leave them out here." };
  if (/\b(?:full|half)[ -]?time\b|\bfinal score\b|\b(?:win|wins|won|winners?|beat|beats|beaten|defeat\w*|victory|victorious|draw|drew|lost|lose|loses|goals?|scored|scorers?|hat[ -]?trick|postponed|cancell?ed|abandoned|walkover|champions?|qualif\w+)\b/i.test(text))
    return { text, error: "Results come from the match record. Use the subtitle for something else, such as “Group A” or “Come and support”." };
  return { text, error: null };
}

/** What the admin should know before sharing. `fix` opens the correction form. */
export function graphicNotes(g: GraphicMatch): { text: string; fix: string | null }[] {
  const m = g.facts;
  const edit = `/admin/matches/${g.id}`;
  const out: { text: string; fix: string | null }[] = [];
  if (m.status === "SCHEDULED" && !m.venue) out.push({ text: "The venue is not confirmed, so it is left out.", fix: `${edit}#fixture` });
  if (m.status === "FULL_TIME" && m.score && m.score.home + m.score.away > 0 && !m.walkover) {
    if (goalsMissing(m)) out.push({ text: "The recorded goals do not add up to the score. Check the result. Scorers are left out.", fix: `${edit}#events` });
    else if (m.goals.some((x) => !x.player)) out.push({ text: "Some scorers are not named, so scorers are left out.", fix: `${edit}#events` });
  }
  if (m.walkover) out.push({ text: "This result was awarded, so the graphic says “Walkover”.", fix: null });
  return out;
}

/** Scorers for each side; empty unless every goal is recorded with a name. */
export function graphicScorers(m: MatchFacts, max = 4): { home: string[]; away: string[] } {
  const lines = scorerLines(m);
  const of = (team: string) => {
    const all = lines.find((l) => l.startsWith(`${team}: `))?.slice(team.length + 2).split("; ") ?? [];
    return all.length > max ? [...all.slice(0, max - 1), `and ${all.length - max + 1} more`] : all;
  };
  return m.home === m.away ? { home: [], away: [] } : { home: of(m.home), away: of(m.away) };
}

/** "Saturday 2 January 2027" in pieces. */
export function dateParts(m: MatchFacts) {
  const [weekday = "", day = "", month = "", year = ""] = m.date.split(" ");
  return { weekday, day, month, year, time: time12(m.kickoff) };
}
export const competitionLine = (m: MatchFacts) => {
  const c = shortCompetition(m.competition);
  return { name: c, round: m.round && !c.toLowerCase().includes(m.round.toLowerCase()) ? m.round : "" };
};
export const winnerSide = (m: MatchFacts): "home" | "away" | null => (m.status !== "FULL_TIME" || !m.score || m.score.home === m.score.away ? null : m.score.home > m.score.away ? "home" : "away");

/* ------------------------------ text fitting ------------------------------ */

/** Width of capitals in Barlow Condensed ExtraBold, in ems; a little generous so text never spills. */
const charWidth = (c: string) => (c === " " ? 0.22 : /[ILJ1.,'’:;!|()-]/.test(c) ? 0.36 : /[MW&@%]/.test(c) ? 0.76 : 0.54);
export const textWidth = (s: string) => [...s.toUpperCase()].reduce((n, c) => n + charWidth(c), 0);

/** The split into `n` lines with the shortest longest line, or null when impossible. */
function split(words: string[], n: number): string[] | null {
  if (n === 1) return [words.join(" ")];
  if (words.length < n) return null;
  let best: string[] | null = null;
  let width = Infinity;
  for (let i = 1; i <= words.length - n + 1; i++) {
    const rest = split(words.slice(i), n - 1);
    if (!rest) continue;
    const lines = [words.slice(0, i).join(" "), ...rest];
    const w = Math.max(...lines.map(textWidth));
    if (w < width) [best, width] = [lines, w];
  }
  return best;
}

/** The largest size at which a name fits, on as few lines as sensible. */
export function fitText(text: string, box: { width: number; max: number; min: number; lines: number }): { size: number; lines: string[] } {
  const words = text.trim().split(/\s+/);
  let best = { size: 0, lines: [text] };
  for (let n = 1; n <= box.lines; n++) {
    const lines = split(words, n);
    if (!lines) break;
    const size = Math.min(box.max, Math.floor(box.width / Math.max(...lines.map(textWidth))));
    // Another line must make the text clearly bigger to be worth it.
    if (size > best.size * 1.12) best = { size, lines };
  }
  if (best.size >= box.min) return best;
  const room = box.width / box.min;
  return { size: box.min, lines: best.lines.map((l) => { let s = l; while (textWidth(s) > room && s.length > 1) s = `${s.replace(/…$/, "").slice(0, -1).trimEnd()}…`; return s; }) };
}

/* --------------------------------- colour --------------------------------- */

const rgb = (hex: string) => {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1];
  return h ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null;
};
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(rgb(a) ?? [0, 0, 0]), luminance(rgb(b) ?? [0, 0, 0])].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** A team colour darkened until white text on it is easy to read. */
export function panelColour(team: string, base: string): string {
  const from = rgb(team);
  const to = rgb(base)!;
  if (!from) return base;
  for (let k = 0.15; k < 1; k += 0.05) {
    const hex = `#${from.map((v, i) => Math.round(v + (to[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
    if (contrast(hex, "#ffffff") >= 6) return hex;
  }
  return base;
}

export function graphicFileName(g: GraphicMatch, o: GraphicOptions, scale = 1): string {
  return pngName([`${slug(g.home.name) || "home"}-v-${slug(g.away.name) || "away"}`, o.template], o.size, scale);
}

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36).replace(/-$/, "");
export function pngName(parts: string[], size: SizeId, scale = 1): string {
  const { width, height } = SIZES[size];
  return `${parts.map((p) => (p.includes("-v-") ? p : slug(p))).filter(Boolean).join("-")}-${width * scale}x${height * scale}.png`;
}

/** The parts of a record a graphic shows: if this changes, the preview is out of date. */
export const recordKey = (g: GraphicMatch) => JSON.stringify([g.facts, g.home, g.away]);
