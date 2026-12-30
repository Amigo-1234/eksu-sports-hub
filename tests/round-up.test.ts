/** Round-up graphics and the fans' player of the match. Run: npm run test:graphics */
import assert from "node:assert/strict";
import { test } from "node:test";
import { orderMatches, periodDays, picturesOf, rangeText, type RoundUpMatch } from "../src/lib/graphics/round-up.ts";
import { potmBlock, potmGoals, share, type GraphicPotm } from "../src/lib/graphics/records.ts";
import type { MatchFacts } from "../src/lib/ai/content.ts";

test("weekends run Friday to Sunday, in campus time", () => {
  const at = (iso: string) => Date.parse(iso);
  const wed = at("2026-12-30T12:00:00Z");
  assert.deepEqual(periodDays("last-weekend", wed), { from: "2026-12-25", to: "2026-12-27" });
  assert.deepEqual(periodDays("next-weekend", wed), { from: "2027-01-01", to: "2027-01-03" });
  assert.deepEqual(periodDays("last-7", wed), { from: "2026-12-24", to: "2026-12-30" });
  assert.deepEqual(periodDays("next-7", wed), { from: "2026-12-30", to: "2027-01-05" });
  // Friday: the last weekend is the previous one; the next weekend starts today.
  assert.deepEqual(periodDays("last-weekend", at("2027-01-01T12:00:00Z")), { from: "2026-12-25", to: "2026-12-27" });
  assert.deepEqual(periodDays("next-weekend", at("2027-01-01T12:00:00Z")), { from: "2027-01-01", to: "2027-01-03" });
  // Sunday evening and Monday: the weekend just played.
  assert.deepEqual(periodDays("last-weekend", at("2027-01-03T18:00:00Z")), { from: "2027-01-01", to: "2027-01-03" });
  assert.deepEqual(periodDays("next-weekend", at("2027-01-03T18:00:00Z")), { from: "2027-01-03", to: "2027-01-03" });
  // 23:30 UTC on Sunday is already Monday on campus.
  assert.deepEqual(periodDays("last-weekend", at("2027-01-03T23:30:00Z")), { from: "2027-01-01", to: "2027-01-03" });
  assert.deepEqual(periodDays("next-weekend", at("2027-01-03T23:30:00Z")), { from: "2027-01-08", to: "2027-01-10" });
});

test("date ranges", () => {
  assert.equal(rangeText("2026-12-25", "2026-12-27"), "25–27 December 2026");
  assert.equal(rangeText("2026-12-30", "2027-01-05"), "30 December 2026 – 5 January 2027");
  assert.equal(rangeText("2026-11-28", "2026-12-01"), "28 November – 1 December 2026");
  assert.equal(rangeText("2027-01-03", "2027-01-03"), "3 January 2027");
});

test("pictures are even and lose no match", () => {
  const list = Array.from({ length: 15 }, (_, i) => i);
  assert.deepEqual(picturesOf(list.slice(0, 8), 7).map((p) => p.length), [4, 4]);
  assert.deepEqual(picturesOf(list, 7).map((p) => p.length), [5, 5, 5]);
  assert.deepEqual(picturesOf(list, 7).flat(), list);
  assert.deepEqual(picturesOf([], 7), [[]]);
  const m = (id: string, competitionId: string, at: string) => ({ id, competitionId, at, home: { name: id } }) as RoundUpMatch;
  assert.deepEqual(orderMatches([m("c", "x", "3"), m("b", "y", "2"), m("a", "x", "1")]).map((x) => x.id), ["a", "c", "b"]);
});

const team = (name: string) => ({ name, code: "ABC", primary: "#7a1f3d", secondary: "#ffffff", crest: null });
const facts: MatchFacts = { home: "A", away: "B", competition: "Cup", round: "", date: "Saturday 26 December 2026", kickoff: "16:00", venue: null, status: "FULL_TIME", score: { home: 2, away: 1 }, halfTime: null, goals: [] };
const lead = { name: "Samad Bello", side: "home" as const, shirt: 9, votes: 7, photo: null };
const p: GraphicPotm = { matchId: "m1", facts, home: team("A"), away: team("B"), vote: { open: false, closesAt: "Mon 28 Dec 2026, 18:00", total: 12, leaders: [lead] } };

test("only a closed vote with one named winner makes a graphic", () => {
  assert.equal(potmBlock(p), null);
  const v = (x: Partial<NonNullable<GraphicPotm["vote"]>>) => potmBlock({ ...p, vote: { ...p.vote!, ...x } })!.why;
  assert.match(v({ open: true }), /still vote/);
  assert.match(v({ leaders: [] }), /No fan voted/);
  assert.match(v({ leaders: [lead, { ...lead, name: "Tunde Ojo" }] }), /level between Samad Bello and Tunde Ojo/);
  assert.match(v({ leaders: [{ ...lead, name: "F8 Player 9" }] }), /no real name/);
  assert.match(v({ leaders: [{ ...lead, name: "No. 9" }] }), /no real name/);
  assert.match(potmBlock({ ...p, vote: null })!.why, /No fan vote/);
  assert.match(potmBlock({ ...p, facts: { ...facts, status: "LIVE" } })!.why, /after full time/);
});

test("the winner's goals come from the record", () => {
  const goal = (player: string, tm: string, own = false) => ({ team: tm, player, minute: "10'", own, penalty: false });
  assert.equal(potmGoals({ ...p, facts: { ...facts, goals: [goal("Samad Bello", "A"), goal("Samad Bello", "B", true), goal("Samad Bello", "B"), goal("Tunde Ojo", "A")] } }), 1);
  assert.equal(share(7, 12), 58);
  assert.equal(share(0, 0), 0);
});
