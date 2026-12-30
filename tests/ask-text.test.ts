/** Messages to organisers and their replies. Run: npm run test:graphics */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ASK_MAX, readScorers, resultsRequest, scorersRequest } from "../src/lib/admin/ask-text.ts";
import { laterResult, readResults, type PendingResult } from "../src/lib/admin/results-text.ts";
import type { OpenGoal, OpenMatch } from "../src/lib/admin/scorers.ts";

const t = (id: string, name: string) => ({ id, name, short_name: name.toUpperCase(), code: id });
const [sun, sho, st, cs] = [t("SUN", "Darul Sunah"), t("SHO", "Shonibare"), t("ST2", "STAT 200L"), t("CS2", "CSC 200L")];
const f = (id: string, at: string, home = sun, away = sho): PendingResult => ({ id, at, competition: "MSSN League", round: null, home, away });
const rows = [f("late", "2026-12-26T11:00:00Z"), f("stat", "2026-12-02T11:30:00Z", st, cs), f("early", "2026-11-28T11:00:00Z", sho, sun)];

test("a results message comes back into the right fixtures, even when teams met twice", () => {
  const sent = resultsRequest(rows);
  assert.match(sent, /MSSN League/);
  assert.deepEqual(readResults(sent, rows), { scores: {}, unread: [] }, "an unanswered message fills in nothing");
  let n = 0;
  const back = sent.replace(/\? - \?/g, () => `${++n} - 0`);
  assert.deepEqual(readResults(back, rows), { scores: { early: { home: 1, away: 0 }, stat: { home: 2, away: 0 }, late: { home: 3, away: 0 } }, unread: [] });
  assert.deepEqual(readResults("Sat 26 Dec\nDarul Sunah 2? - 1? Shonibare", rows).scores, { late: { home: 2, away: 1 } });
  assert.deepEqual(readResults("Sat 26 Dec\nDarul Sunah 2 - ? Shonibare", rows).scores, {}, "half an answer is no answer");
});

test("walkovers, matches not played and other dates are left to the admin", () => {
  const r = readResults("Sat 26 Dec\nDarul Sunah 3 - 0 Shonibare walkover\nSTAT 200L ? - ? CSC 200L not played\nSTAT 200L 1 - 0 CSC 200L", rows);
  assert.deepEqual(r.scores, {});
  assert.deepEqual(r.unread.map((u) => /ordinary/.test(u.why)), [true, true, false]);
  assert.match(r.unread[2].why, /another date/);
});

test("a fixture already played on a later date is not asked for or filled in", () => {
  const done = [{ competition: "c", at: "2026-12-12T09:00:00Z", home: { id: "SHO", short_name: "SHONIBARE" }, away: { id: "SUN", short_name: "DARUL SUNAH" }, score: "3–1" }];
  const played = laterResult({ competition: "c", at: "2026-11-28T11:00:00Z", home: "SUN", away: "SHO" }, done);
  assert.equal(played?.score, "3–1");
  assert.equal(laterResult({ competition: "c", at: "2026-12-26T11:00:00Z", home: "SUN", away: "SHO" }, done), null, "an earlier result is another match");
  assert.equal(laterResult({ competition: "other", at: "2026-11-28T11:00:00Z", home: "SUN", away: "SHO" }, done), null);
  const moved = { ...rows[2], played };
  assert.doesNotMatch(resultsRequest([moved, rows[1]]), /Shonibare/);
  const r = readResults("Darul Sunah 1-3 Shonibare", [moved]);
  assert.deepEqual(r.scores, {});
  assert.match(r.unread[0].why, /already have a later result/);
  assert.deepEqual(readResults("Darul Sunah 1-3 Shonibare", [moved, rows[0]]).scores, { late: { home: 1, away: 3 } });
});

test("a long list is cut to the newest matches", () => {
  const many = Array.from({ length: 25 }, (_, i) => f(`m${i}`, `2026-12-${String(26 - i).padStart(2, "0")}T11:00:00Z`));
  assert.equal(resultsRequest(many).match(/\? - \?/g)!.length, ASK_MAX);
  assert.match(resultsRequest(many), /Sat 26 Dec/);
});

const goal = (id: string, side: "home" | "away", minute = "90'", kind: OpenGoal["kind"] = "GOAL"): OpenGoal => ({ id, side, minute, kind, standIn: null });
const people = (...names: string[]) => names.map((name, i) => ({ id: name, shirt: i + 1, name }));
const match = (id: string, at: string, goals: OpenGoal[]): OpenMatch => ({ id, at, competition: "Cup", home: { id: "h", name: "FOUNTAIN FC" }, away: { id: "a", name: "EKSUTH FC" }, score: { home: 2, away: 1 }, unknown: false, goals, players: { home: people("Samad Bello", "Ade Ojo", "Ade Bello"), away: people("Tunde O'Neil") } });
const open = [match("m1", "2026-12-20T12:00:00Z", [goal("g1", "home"), goal("g2", "home"), goal("g3", "away", "23'", "PENALTY_GOAL")]), match("m2", "2026-12-10T12:00:00Z", [goal("g4", "home")])];
const reply = (...names: string[]) => scorersRequest(open).replace(/: \?/g, () => `: ${names.shift() ?? "?"}`);

test("a scorers message names no player and an unanswered one fills in nothing", () => {
  const sent = scorersRequest(open);
  assert.doesNotMatch(sent, /Samad|Tunde/);
  assert.match(sent, /EKSUTH FC penalty 23': \?/);
  assert.deepEqual(readScorers(sent, open), { picks: {}, unread: [] });
});

test("names go to the right goals; empty ones stay empty", () => {
  assert.deepEqual(readScorers(reply("ade ojo", "Samad", "not known", "*Tunde O’Neil*"), open), { picks: { g4: "Ade Ojo", g1: "Samad Bello", g3: "Tunde O'Neil" }, unread: [] });
});

test("a name that fits nobody, or two players, is reported and never guessed", () => {
  const r = readScorers(reply("Bello", "Samed", "Samad and Ade", "7"), open);
  assert.deepEqual(r.picks, {});
  assert.equal(r.unread.length, 4);
  assert.match(readScorers(reply("Samad 9"), open).unread[0].why, /number 1/);
});

test("goals under a heading that is not waiting never go to the match before it", () => {
  const r = readScorers(`${scorersRequest([open[1]])}\n\nROMS 1-0 FOUNTAIN FC, Sun 6 Dec\nFOUNTAIN FC goal: Samad Bello`, open);
  assert.deepEqual(r.picks, {});
  assert.equal(r.unread.length, 2);
});
