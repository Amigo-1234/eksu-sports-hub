/**
 * Turns fixtures from a WhatsApp message (or read off a poster) into rows an
 * admin can check. Pure: shared by the import page, the server action and
 * tests/ai-import.test.ts.
 *
 * Reading words and deciding what they mean are kept apart. The text parser
 * below, or Gemini for a picture, only copies out what is written ("Sunday",
 * "2 PM", "Aduralere"). Ordinary code then works out the date, the time, the
 * team and the venue, the same way every time. Anything missing or unclear is
 * left empty with a note: nothing is guessed.
 */
import { matchName, type Named } from "../name-match.ts";
import { formatDateOnly, fromWatInput, toWatInput } from "./time.ts";

export const FIXTURE_IMPORT_MAX = 40;
export const FIXTURE_TEXT_MAX = 6000;

/** What was written, copied as it stands ("" when not given). */
export interface WrittenFixture {
  home: string;
  away: string;
  date: string;
  time: string;
  venue: string;
  round: string;
  /** The reader could not make this one out properly. */
  unsure?: boolean;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/* ------------------------------ dates ------------------------------ */

const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAY = "sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?";
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_MONTH = `\\d{1,2}(?:st|nd|rd|th)?\\s*(?:of\\s+)?[-\\s]?(?:${MONTH})\\b\\.?(?:,?\\s*(?:20\\d\\d))?`;
const MONTH_DAY = `(?:${MONTH})\\b\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?!\\s*[:.]\\d)(?:,?\\s*20\\d\\d)?`;
const NUMERIC = "\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.-]\\d{1,2}[/.-](?:20)?\\d\\d|\\d{1,2}/\\d{1,2}";
const DATE_RE = new RegExp(
  `\\b(?:(?:next|this|on)\\s+)?(?:(?:${WEEKDAY})\\b\\.?[\\s,]*(?:the\\s+)?)?(?:${DAY_MONTH}|${MONTH_DAY}|${NUMERIC})(?![\\d])|\\b(?:(?:next|this|on)\\s+)?(?:${WEEKDAY})\\b|\\b(?:today|tonight|tomorrow|tmrw)\\b`,
  "i",
);

const DAY_MS = 86_400_000;
const keyOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export interface Read {
  value: string;
  /** Why the admin should look twice. */
  note: string | null;
}

/** "Sunday", "3rd January", "31/12/2026" → "2027-01-03", in campus time. Empty when it cannot be known. */
export function readDate(written: string, now: number): Read {
  const s = clean(written).toLowerCase();
  if (!s) return { value: "", note: "No date given." };
  const today = Date.parse(`${toWatInput(new Date(now).toISOString()).slice(0, 10)}T00:00:00Z`);
  const wd = s.match(new RegExp(`\\b(${WEEKDAY})\\b`))?.[1];
  const weekday = wd ? WEEKDAYS.indexOf(wd.slice(0, 3)) : -1;

  let d = 0;
  let m = 0;
  let y = 0;
  let hit = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (hit) [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = s.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-]((?:20)?\d\d))?\b/))) {
    [d, m, y] = [Number(hit[1]), Number(hit[2]), Number(hit[3] ?? 0)]; // Nigeria writes the day first.
    if (y && y < 100) y += 2000;
  } else {
    const word = s.match(new RegExp(`\\b(${MONTH})\\b`))?.[1];
    if (word) {
      m = MONTHS.indexOf(word.slice(0, 3)) + 1;
      d = Number(s.replace(/\b20\d\d\b/, " ").match(/\b(\d{1,2})(?:st|nd|rd|th)?/)?.[1] ?? 0);
      y = Number(s.match(/\b(20\d\d)\b/)?.[1] ?? 0);
    }
  }

  if (m || d) {
    const make = (year: number) => {
      const t = Date.UTC(year, m - 1, d);
      const x = new Date(t);
      return m >= 1 && m <= 12 && d >= 1 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? t : NaN;
    };
    let note: string | null = null;
    let t = make(y || new Date(today).getUTCFullYear());
    if (!y && !Number.isNaN(t)) {
      // No year written: the coming one, unless the day has only just passed.
      if (t < today - 60 * DAY_MS) t = make(new Date(today).getUTCFullYear() + 1);
    }
    if (Number.isNaN(t)) return { value: "", note: `“${clean(written)}” is not a real date.` };
    if (weekday >= 0 && new Date(t).getUTCDay() !== weekday)
      note = `Written as ${WEEKDAY_NAMES[weekday]}, but ${formatDateOnly(keyOf(t))} is a ${WEEKDAY_NAMES[new Date(t).getUTCDay()]}. Check the date.`;
    else if (t < today) note = "This date has passed.";
    return { value: keyOf(t), note };
  }

  // Only a day name: it depends on when the message was written, so always worth a look.
  if (/\b(today|tonight)\b/.test(s)) return { value: keyOf(today), note: `“${clean(written)}” read as ${formatDateOnly(keyOf(today))}.` };
  if (/\b(tomorrow|tmrw)\b/.test(s)) return { value: keyOf(today + DAY_MS), note: `“${clean(written)}” read as ${formatDateOnly(keyOf(today + DAY_MS))}.` };
  if (weekday >= 0) {
    if (/\bnext\b/.test(s)) return { value: "", note: `“${clean(written)}” could mean two different weeks. Choose the date.` };
    const t = today + ((weekday - new Date(today).getUTCDay() + 7) % 7) * DAY_MS;
    return { value: keyOf(t), note: `“${clean(written)}” read as ${formatDateOnly(keyOf(t))}.` };
  }
  return { value: "", note: `Could not read the date “${clean(written)}”.` };
}

/* ------------------------------ times ------------------------------ */

const TIME_RE =
  /\b(?:by\s+|at\s+)?(?:\d{1,2}(?:\s*[:.]\s*\d{2})?\s*(?:a\.?m\b\.?|p\.?m\b\.?|noon\b|o'?clock\b(?:\s*(?:a\.?m|p\.?m)\b\.?)?)|[01]?\d:[0-5]\d(?!\d)|2[0-3]:[0-5]\d(?!\d)|noon\b|midday\b|(?:[01]\d|2[0-3])[0-5]\d\s*h(?:rs|ours)?\b)(?:\s*(?:prompt|sharp|wat))?/i;

/** "2 PM", "14:00", "4:30" → "14:00". A bare "7:30" stays empty: morning or evening cannot be known. */
export function readTime(written: string): Read {
  const s = clean(written).toLowerCase().replace(/\s*([:.])\s*(?=\d)/g, ":");
  if (!s) return { value: "", note: "No kick-off time given." };
  const bad = { value: "", note: `Could not read the time “${clean(written)}”.` };
  if (/^\D*(noon|midday)/.test(s)) return { value: "12:00", note: null };
  const m = s.match(/(\d{1,2}):?(\d{2})?/);
  if (!m) return bad;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return bad;
  const half = /\d\s*p\.?m|o'?clock\s*p/.test(s) ? "pm" : /\d\s*a\.?m|o'?clock\s*a/.test(s) ? "am" : null;
  let note: string | null = null;
  if (half) {
    if (h > 12 || h === 0) return bad;
    h = (h % 12) + (half === "pm" ? 12 : 0);
    if (h < 6) note = `${clean(written)} is very early. Check the time.`;
  } else if (h >= 1 && h <= 6 && !/^\D*0/.test(s)) {
    h += 12;
    note = `“${clean(written)}” read as afternoon.`;
  } else if (h >= 7 && h <= 11 && !/^\D*0\d/.test(s)) {
    return { value: "", note: `Is “${clean(written)}” morning or evening?` };
  }
  return { value: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, note };
}

/* ---------------------- reading a pasted message -------------------- */

const VS = /\s+(?:vs?|versus)\.?\s+|\s*(?:🆚|⚔️?)\s*/iu;
const GROUND = /\b(pitch|field|stadium|ground|bowl|complex|arena|turf|park)\b/i;
const ROUND = /\b(?:(?:match\s*day|md|round|week|game\s*week|leg)\s*(?:\d{1,2}|one|two|three|four|five|six)\b|group\s+(?:[a-h]|\d)\b|round of \d+|(?:quarter|semi)[\s-]?finals?|third[\s-]place(?:\s+(?:play-?off|match))?|play-?offs?|(?<!-)\bfinals?\b)/i;
const LABEL = /^\W*(date|day|time|kick[\s-]?off|ko|venue|pitch|ground|location)\s*[:=–-]\s*/i;
const EMPTY = /^[\s|,;:()[\]–—-]*$/;

/** Reads the matches out of a message. Lines that are not fixtures come back in `other`. */
export function parseFixtureText(text: string): { fixtures: WrittenFixture[]; other: string[] } {
  type Part = { date: string; time: string; venue: string; round: string };
  const items: ({ match: true; f: WrittenFixture } | { match: false; part: Part })[] = [];
  const other: string[] = [];

  for (const raw of text.slice(0, FIXTURE_TEXT_MAX).split(/\r?\n/)) {
    let s = raw.replace(/[*_~`•▪●◦]/g, " ").replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "");
    s = clean(s.replace(/(?!🆚)\p{Extended_Pictographic}|\ufe0f/gu, (c) => (c.startsWith("⚔") ? c : " ")));
    if (!/[\p{L}\d]/u.test(s)) continue;
    const label = s.match(LABEL)?.[1].toLowerCase() ?? "";
    if (label) s = s.replace(LABEL, "");
    const part: Part = { date: "", time: "", venue: "", round: "" };
    const take = (re: RegExp) => {
      const m = s.match(re);
      if (!m) return "";
      s = s.replace(m[0], " | ");
      return clean(m[0]);
    };
    // Numeric dates like 3.1.27 would otherwise look like times.
    part.date = take(DATE_RE).replace(/^on\s+/i, "");
    part.time = take(TIME_RE).replace(/^(by|at)\s+/i, "");

    const sides = s.split(VS);
    if (sides.length === 2) {
      const pieces = (x: string) =>
        x
          .split(/\s*[|,;()[\]–—]\s*|\s+-\s+|:\s+|\s+@\s*|\s+at\s+(?=\S)/i)
          .map((p) => clean(p.replace(/^\W+/, "")))
          .filter((p) => !EMPTY.test(p));
      const left = pieces(sides[0]);
      const right = pieces(sides[1]);
      const home = clean((left.pop() ?? "").replace(/^(?:match\s*)?\d{1,2}\s*[.):]?\s+(?=\p{L})/iu, ""));
      const away = right.shift() ?? "";
      if (!home || !away) {
        other.push(clean(raw));
        continue;
      }
      for (const x of [...left, ...right]) {
        if (GROUND.test(x) && !part.venue) part.venue = x;
        else if (ROUND.test(x) && !part.round) part.round = x;
        // Something after the teams that is not a date, time or round is most likely the ground.
        else if (right.includes(x) && !part.venue && !/^(match|game|kick[\s-]?off|by|at|time|date|prompt)\b/i.test(x) && x.length > 2) part.venue = x;
      }
      items.push({ match: true, f: { home: home.slice(0, 80), away: away.slice(0, 80), ...part } });
      continue;
    }

    const rest = clean(s.replace(/\|/g, " ").replace(/^\W+|\W+$/g, ""));
    if (/venue|pitch|ground|location/.test(label)) part.venue = rest;
    else if (rest) {
      const round = rest.match(ROUND)?.[0];
      if (round) part.round = clean(round);
      else if (GROUND.test(rest) && rest.length <= 60) part.venue = rest.replace(/^(?:at|venue)\s+/i, "");
      else if (!part.date && !part.time) other.push(clean(raw));
    }
    if (part.date || part.time || part.venue || part.round) items.push({ match: false, part });
  }

  // A detail on its own line belongs to the matches under it when it comes first
  // (a heading), or to the match just above it when the matches come first.
  const firstMatch = items.findIndex((i) => i.match);
  for (const key of ["date", "time", "venue", "round"] as const) {
    const firstDetail = items.findIndex((i) => !i.match && i.part[key]);
    if (firstDetail < 0 || firstMatch < 0) continue;
    if (firstDetail < firstMatch) {
      let current = "";
      for (const i of items) {
        if (!i.match) current = i.part[key] || current;
        else if (!i.f[key]) i.f[key] = current;
      }
    } else {
      let open: WrittenFixture[] = [];
      for (const i of items) {
        if (i.match) open.push(i.f);
        else if (i.part[key]) {
          for (const f of open) if (!f[key]) f[key] = i.part[key];
          open = [];
        }
      }
    }
  }
  return { fixtures: items.flatMap((i) => (i.match ? [i.f] : [])).slice(0, FIXTURE_IMPORT_MAX), other };
}

/* ------------------------------ rows -------------------------------- */

export interface ImportRow {
  written: WrittenFixture;
  homeId: string;
  awayId: string;
  venueId: string;
  date: string;
  time: string;
  round: string;
  /** Things to look at, fixed when the row was read. */
  notes: string[];
  include: boolean;
}

export interface ExistingFixture {
  id: string;
  competition_id: string;
  home_team_id: string;
  away_team_id: string;
  scheduled_at: string;
  status: string;
}

/** "MATCHDAY 2" → "Matchday 2". */
const tidyRound = (s: string) => clean(s).slice(0, 60).toLowerCase().replace(/^\p{L}/u, (c) => c.toUpperCase()).replace(/\bgroup ([a-h])\b/gi, (_, g: string) => `Group ${g.toUpperCase()}`);

export function toImportRows(written: WrittenFixture[], ctx: { teams: Named[]; venues: Named[]; now: number }): ImportRow[] {
  const name = (list: Named[], id: string) => list.find((x) => x.id === id)?.name ?? "";
  return written.slice(0, FIXTURE_IMPORT_MAX).map((w) => {
    const notes: string[] = [];
    if (w.unsure) notes.push("Hard to read in the picture. Check every detail.");
    const team = (side: string) => {
      const m = matchName(side, ctx.teams);
      if (!m.id) notes.push(m.near.length ? `“${side}” could be ${m.near.slice(0, 3).map((i) => name(ctx.teams, i)).join(" or ")}.` : `No team called “${side}” in this competition.`);
      else if (!m.sure) notes.push(`“${side}” read as ${name(ctx.teams, m.id)}.`);
      return m.id ?? "";
    };
    const homeId = team(w.home);
    const awayId = team(w.away);
    const date = readDate(w.date, ctx.now);
    const time = readTime(w.time);
    for (const n of [date.note, time.note]) if (n) notes.push(n);
    let venueId = "";
    if (w.venue) {
      const v = matchName(w.venue, ctx.venues);
      venueId = v.id ?? "";
      if (!v.id) notes.push(`Venue “${w.venue}” is not in your list. Choose one, or leave it to be confirmed.`);
      else if (!v.sure) notes.push(`Venue “${w.venue}” read as ${name(ctx.venues, v.id)}.`);
    }
    return { written: w, homeId, awayId, venueId, date: date.value, time: time.value, round: tidyRound(w.round), notes, include: true };
  });
}

export const kickoffIso = (r: Pick<ImportRow, "date" | "time">): string | null => (r.date && r.time ? fromWatInput(`${r.date}T${r.time}`) : null);

const samePair = (a: { h: string; a: string }, b: { h: string; a: string }) => (a.h === b.h && a.a === b.a) || (a.h === b.a && a.a === b.h);

/** What stops each row being saved (`stop`) or only deserves a look (`warn`), checked again after every edit. */
export function checkRows(rows: ImportRow[], competitionId: string, existing: ExistingFixture[]): { stop: string[]; warn: string[] }[] {
  return rows.map((r, i) => {
    const stop: string[] = [];
    const warn: string[] = [];
    if (!r.include) return { stop, warn };
    if (!r.homeId) stop.push("Choose the home team.");
    if (!r.awayId) stop.push("Choose the away team.");
    if (r.homeId && r.homeId === r.awayId) stop.push("Home and away are the same team.");
    if (!r.date) stop.push("Choose the date.");
    if (!r.time) stop.push("Choose the kick-off time.");
    const iso = kickoffIso(r);
    if (r.homeId && r.awayId && iso) {
      const pair = { h: r.homeId, a: r.awayId };
      const t = Date.parse(iso);
      const dup = existing.find(
        (e) => e.competition_id === competitionId && e.status !== "CANCELLED" && samePair(pair, { h: e.home_team_id, a: e.away_team_id }) && toWatInput(e.scheduled_at).slice(0, 10) === r.date,
      );
      if (dup) stop.push("This fixture is already on the site.");
      const other = existing.find((e) => !dup && e.competition_id === competitionId && e.status === "SCHEDULED" && samePair(pair, { h: e.home_team_id, a: e.away_team_id }));
      if (other) warn.push(`These teams already have a fixture on ${formatDateOnly(toWatInput(other.scheduled_at).slice(0, 10))}. If it moved, reschedule that one instead.`);
      if (rows.some((x, j) => j < i && x.include && x.date === r.date && samePair(pair, { h: x.homeId, a: x.awayId }))) stop.push("This match is in the list twice.");
      const busy = rows.some((x, j) => j !== i && x.include && x.date === r.date && [x.homeId, x.awayId].some((id) => id && (id === r.homeId || id === r.awayId)) && !samePair(pair, { h: x.homeId, a: x.awayId }));
      if (busy) warn.push("A team plays twice on this day.");
      const clash = r.venueId && rows.some((x, j) => j !== i && x.include && x.venueId === r.venueId && kickoffIso(x) === iso);
      if (clash) warn.push("Two matches at this venue start at the same time.");
      if (existing.some((e) => e.competition_id !== competitionId && e.status === "SCHEDULED" && Math.abs(Date.parse(e.scheduled_at) - t) < 2 * 3_600_000 && [e.home_team_id, e.away_team_id].some((id) => id === r.homeId || id === r.awayId)))
        warn.push("One of these teams has another match within two hours.");
    }
    return { stop, warn };
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The rows a browser submitted, or what is wrong with them. Trusts nothing: ids, dates and times are checked again. */
export function readSubmittedRows(json: string): ImportRow[] | string {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return "The list could not be read. Reload the page and try again.";
  }
  if (!Array.isArray(raw) || !raw.length) return "There are no fixtures to add.";
  if (raw.length > FIXTURE_IMPORT_MAX) return `Add at most ${FIXTURE_IMPORT_MAX} fixtures at a time.`;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const rows: ImportRow[] = [];
  for (const [i, r] of raw.entries()) {
    const o = (r ?? {}) as Record<string, unknown>;
    const row = { homeId: str(o.homeId), awayId: str(o.awayId), venueId: str(o.venueId), date: str(o.date), time: str(o.time), round: str(o.round).slice(0, 60) };
    if (!UUID.test(row.homeId) || !UUID.test(row.awayId) || (row.venueId && !UUID.test(row.venueId)) || !kickoffIso(row)) return `Fixture ${i + 1} is incomplete.`;
    rows.push({ ...row, include: true, notes: [], written: { home: "", away: "", date: "", time: "", venue: "", round: "" } });
  }
  return rows;
}
