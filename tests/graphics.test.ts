/** Match graphics and record checks. Run: npm run test:graphics */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  availableTemplates, checkSubtitle, contrast, dateParts, defaultOptions, fitText, graphicFileName, graphicNotes, graphicScorers, panelColour, recordKey, SIZES, TEMPLATES, textWidth, THEMES, winnerSide,
  type GraphicMatch,
} from "../src/lib/graphics/match-graphic.ts";
import type { MatchFacts } from "../src/lib/ai/content.ts";
import { completion, recordIssues, reviewRecords, type RecordMatch } from "../src/lib/admin/record-issues.ts";
import { readNote } from "../src/lib/match-note.ts";

const goal = (team: string, player: string | null, minute: string, x = {}) => ({ team, player, minute, own: false, penalty: false, ...x });
const ft: MatchFacts = {
  home: "Roms", away: "Galacticos", competition: "NLO Cup 2026/27 (EKSU Galacticos FA)", round: "Matchday 2", date: "Saturday 2 January 2027", kickoff: "16:00", venue: null, status: "FULL_TIME",
  score: { home: 0, away: 3 }, halfTime: { home: 0, away: 2 }, goals: [goal("Galacticos", "Samad Bello", "12'"), goal("Galacticos", "Samad Bello", "40'"), goal("Galacticos", "Tunde Ojo", "70'")],
};
const team = (name: string) => ({ name, code: "ABC", primary: "#7a1f3d", secondary: "#ffffff", crest: null });
const g = (facts: MatchFacts): GraphicMatch => ({ id: "m1", facts, home: team(facts.home), away: team(facts.away) });

test("a design is offered only when the record makes it true", () => {
  const of = (x: Partial<MatchFacts>) => availableTemplates({ ...ft, ...x }).templates;
  assert.deepEqual(of({}), ["fulltime", "premium", "halftime"]);
  assert.deepEqual(of({ halfTime: null }), ["fulltime", "premium"]);
  assert.deepEqual(of({ score: null }), []);
  assert.deepEqual(of({ status: "SCHEDULED", score: null }), ["matchday", "fixture"]);
  assert.deepEqual(of({ status: "HALF_TIME", score: null }), ["halftime"]);
  assert.deepEqual(of({ status: "HALF_TIME", score: null, halfTime: null }), []);
  // Unfinished, unknown or cancelled: never a result, even if a score is present.
  for (const status of ["LIVE", "NO_RESULT", "POSTPONED", "CANCELLED", "ABANDONED"] as const) {
    const a = availableTemplates({ ...ft, status });
    assert.deepEqual(a.templates, []);
    assert.ok(a.why);
  }
});

test("the subtitle cannot carry a score, a time or a result", () => {
  for (const bad of ["3-0", "It ended 2 – 1", "3 nil", "Won 4 to 1", "Kick-off 4:00", "4pm", "Full time", "Galacticos win", "Champions!", "Match postponed", "Hat-trick hero"]) assert.ok(checkSubtitle(bad).error, bad);
  for (const good of ["Come and support", "Group A, 2026/2027", "EKSU Sports Complex", ""]) assert.equal(checkSubtitle(good).error, null, good);
  assert.equal(checkSubtitle("Big one \u{1F525}").text, "Big one");
  assert.ok(checkSubtitle("a".repeat(200)).text.length <= 60);
});

test("headings on result designs are fixed", () => {
  for (const t of ["halftime", "fulltime", "premium"] as const) assert.equal(TEMPLATES[t].headings.length, 0);
  assert.equal(defaultOptions("fulltime").heading, "Full time");
});

test("scorers appear only when every goal is recorded with a name", () => {
  assert.deepEqual(graphicScorers(ft), { home: [], away: ["Samad Bello 12', 40'", "Tunde Ojo 70'"] });
  assert.deepEqual(graphicScorers({ ...ft, goals: ft.goals.slice(1) }).away, []);
  assert.deepEqual(graphicScorers({ ...ft, goals: [...ft.goals.slice(1), goal("Galacticos", null, "80'")] }).away, []);
  const many = { ...ft, score: { home: 0, away: 6 }, goals: Array.from({ length: 6 }, (_, i) => goal("Galacticos", `Player ${"ABCDEF"[i]}`, `${i + 1}'`)) };
  assert.deepEqual(graphicScorers(many, 4).away.at(-1), "and 3 more");
  assert.match(graphicNotes(g({ ...ft, goals: [] }))[0].text, /do not add up/);
  assert.match(graphicNotes(g({ ...ft, status: "SCHEDULED", score: null, goals: [] }))[0].text, /venue is not confirmed/);
  assert.match(graphicNotes(g({ ...ft, walkover: true, goals: [] }))[0].text, /Walkover/);
});

test("long names fit their box, whole words first, and are only cut as a last resort", () => {
  for (const name of ["Roms", "Galacticos", "Agbana Wonderful Football Academy", "Department of International Relations and Peace Management Titans", "Satellite Humah"]) {
    for (const width of [262, 400, 478]) {
      const f = fitText(name, { width, max: 76, min: 28, lines: 3 });
      assert.ok(f.lines.length <= 3 && f.size >= 28 && f.size <= 76);
      for (const l of f.lines) assert.ok(textWidth(l) * f.size <= width + 1, `${name} at ${width}`);
      if (!f.lines.join().includes("…")) assert.equal(f.lines.join(" "), name);
    }
  }
  assert.equal(fitText("Agbana Wonderful Football Academy", { width: 400, max: 62, min: 34, lines: 3 }).lines.join(" "), "Agbana Wonderful Football Academy");
  assert.match(fitText("Supercalifragilisticexpialidocious", { width: 262, max: 48, min: 28, lines: 3 }).lines[0], /…$/);
});

test("white text stays readable on any team colour", () => {
  for (const c of ["#ffffff", "#ffd400", "#00ff00", "#7a1f3d", "#000000", "not a colour"]) for (const t of Object.values(THEMES)) assert.ok(contrast(panelColour(c, t.deep), "#ffffff") >= 6, c);
});

test("dates, winner, file name and sizes", () => {
  assert.deepEqual(dateParts(ft), { weekday: "Saturday", day: "2", month: "January", year: "2027", time: "4:00 PM" });
  assert.equal(winnerSide(ft), "away");
  assert.equal(winnerSide({ ...ft, score: { home: 1, away: 1 } }), null);
  assert.equal(winnerSide({ ...ft, status: "LIVE" }), null);
  assert.deepEqual(Object.values(SIZES).map((s) => `${s.width}x${s.height}`), ["1080x1350", "1080x1080", "1080x1920"]);
  assert.equal(graphicFileName(g(ft), { ...defaultOptions("fulltime"), size: "square" }), "roms-v-galacticos-fulltime-1080x1080.png");
  assert.notEqual(recordKey(g(ft)), recordKey(g({ ...ft, score: { home: 1, away: 3 } })));
});

/* ---------------------------- record checks ---------------------------- */

const NOW = Date.parse("2026-12-30T12:00:00Z");
const rec: RecordMatch = {
  id: "m1", label: "A v B", home: "A", away: "B", competition: "Cup", at: "2026-12-28T15:00:00Z", status: "FT", statusNote: null, score: { home: 1, away: 1 },
  goals: [{ side: "home", scorer: "NAMED" }, { side: "away", scorer: "NAMED" }], lineups: { home: true, away: true }, override: false, replaced: false, venueConfirmed: true, round: "Final", report: "PUBLISHED",
};
const kinds = (x: Partial<RecordMatch>) => recordIssues({ ...rec, ...x }, NOW).map((i) => i.kind);

test("complete records raise nothing; each gap is named and linked", () => {
  assert.deepEqual(kinds({}), []);
  assert.deepEqual(kinds({ goals: [rec.goals[0]] }), ["score"]);
  assert.deepEqual(kinds({ goals: [...rec.goals, { side: "away", scorer: "NAMED" }] }), ["score"]);
  assert.deepEqual(kinds({ goals: [rec.goals[0], { side: "away", scorer: "NONE" }] }), ["scorer"]);
  assert.deepEqual(kinds({ lineups: { home: false, away: false } }), ["lineup", "lineup"]);
  assert.deepEqual(kinds({ report: null }), ["report"]);
  assert.deepEqual(kinds({ report: "DRAFT" }), ["report"]);
  assert.equal(recordIssues({ ...rec, lineups: { home: true, away: false } }, NOW)[0].href, "/admin/matches/m1/lineup/away");
});

test("walkovers need no goals or line-ups; typed-in results need no line-ups", () => {
  const bare = { goals: [], lineups: { home: false, away: false } };
  assert.deepEqual(kinds({ ...bare, score: { home: 3, away: 0 }, statusNote: "Walkover. B did not appear" }), []);
  assert.deepEqual(kinds({ lineups: bare.lineups, statusNote: "Result entered by admin. Paper sheet" }), []);
});

test("unfinished, late and upcoming matches", () => {
  const s = { status: "SCHEDULED" as const, report: null, goals: [], score: { home: 0, away: 0 } };
  assert.deepEqual(kinds(s), ["result"]);
  assert.deepEqual(kinds({ ...s, at: "2026-12-30T10:00:00Z" }), []);
  assert.deepEqual(kinds({ ...s, at: "2027-01-02T15:00:00Z" }), []);
  assert.deepEqual(kinds({ ...s, at: "2027-01-02T15:00:00Z", venueConfirmed: false, round: null }), ["fixture", "fixture"]);
  assert.deepEqual(kinds({ ...s, at: "2027-01-01T23:00:00Z" }), ["fixture"]);
  assert.deepEqual(kinds({ ...s, status: "2H" }), ["result"]);
  assert.deepEqual(kinds({ ...s, status: "2H", at: "2026-12-30T11:00:00Z" }), []);
  assert.deepEqual(kinds({ ...s, status: "POSTPONED" }), ["fixture"]);
  assert.deepEqual(kinds({ ...s, status: "CANCELLED" }), []);
});

test("the review is newest first, most serious first, and counts matches", () => {
  const old = { ...rec, id: "old", at: "2026-12-20T15:00:00Z", report: null, goals: [] };
  const r = reviewRecords([old, { ...rec, id: "new", report: null }, rec], NOW);
  assert.deepEqual(r.rows.map((x) => x.match.id), ["new", "old"]);
  assert.deepEqual(r.rows[1].issues.map((i) => i.kind), ["score", "score", "report"]);
  const soon = { ...rec, status: "SCHEDULED" as const, venueConfirmed: false, goals: [] };
  assert.deepEqual(reviewRecords([{ ...soon, id: "later", at: "2027-01-09T15:00:00Z" }, { ...soon, id: "soon", at: "2027-01-02T15:00:00Z" }, old], NOW).rows.map((x) => x.match.id), ["old", "soon", "later"]);
  assert.equal(r.counts.report, 2);
  assert.equal(r.counts.score, 1);
  assert.deepEqual(reviewRecords([old, { ...rec, id: "new", report: null }], NOW, { kind: "score" }).rows.map((x) => x.match.id), ["old"]);
});

test("notes are read sentence by sentence", () => {
  assert.equal(readNote(null).walkover, false);
  assert.equal(readNote("Walkover. B did not appear").walkover, true);
  const n = readNote("Final score reported by the organisers. Scorers and times were not reported.");
  assert.deepEqual([n.reported, n.scorersUnknown, n.minutesUnknown], [true, true, true]);
  assert.equal(readNote("Scorers: Ade, Bola. Substitutions not recorded.").scorersUnknown, false);
});

test("a gap the note explains is a known gap, not an error", () => {
  const m = { ...rec, goals: [], statusNote: "Final score reported by the organisers. Scorers were not reported." };
  assert.deepEqual(recordIssues(m, NOW).map((i) => [i.kind, i.severity]), [["scorer", "low"], ["scorer", "low"]]);
  assert.equal(recordIssues({ ...m, statusNote: null }, NOW)[0].severity, "high");
  // More goals than the score is always an error.
  assert.equal(recordIssues({ ...m, goals: [rec.goals[0], rec.goals[0], rec.goals[1]] }, NOW)[0].severity, "high");
});

test("stand-in scorers, overrides and replaced fixtures", () => {
  assert.deepEqual(kinds({ goals: [rec.goals[0], { side: "away", scorer: "PLACEHOLDER" }] }), ["attribution"]);
  assert.deepEqual(kinds({ lineups: { home: false, away: false }, override: true }), []);
  const off = { goals: [], report: null, score: { home: 0, away: 0 } };
  assert.deepEqual(kinds({ ...off, status: "POSTPONED", replaced: true }), []);
  assert.deepEqual(kinds({ ...off, status: "ABANDONED" }), ["decision"]);
  assert.deepEqual(kinds({ ...off, status: "ABANDONED", replaced: true }), []);
});

test("completion counts only what is expected", () => {
  const of = (x: Partial<RecordMatch>) => completion({ ...rec, ...x }, NOW);
  assert.deepEqual([of({})!.done, of({})!.total], [5, 5]);
  const gap = of({ goals: [], statusNote: "Final score reported. Scorers were not reported." })!;
  assert.deepEqual([gap.done, gap.total], [3, 3]);
  assert.equal(gap.fields.find((f) => f.label === "Scorers")!.state, "gap");
  assert.equal(of({ lineups: { home: true, away: false } })!.done, 4);
  assert.equal(of({ status: "CANCELLED" }), null);
  const next = of({ status: "SCHEDULED", at: "2027-01-02T15:00:00Z", venueConfirmed: false, goals: [] })!;
  assert.deepEqual([next.done, next.total], [1, 2]);
  assert.deepEqual(of({ status: "SCHEDULED", goals: [] })!.fields.at(-1), { label: "Result", state: "missing" });
});

test("severity filter keeps matching points only", () => {
  const r = reviewRecords([{ ...rec, goals: [], report: null }], NOW, { severity: "low" });
  assert.deepEqual(r.rows[0].issues.map((i) => i.kind), ["report"]);
  assert.deepEqual(r.severities, { high: 1, medium: 0, low: 1 });
});
