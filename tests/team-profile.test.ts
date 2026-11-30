import assert from "node:assert/strict";
import { test } from "node:test";
import { recordSentences, teamRecord, type RecordMatch } from "../src/lib/team-profile.ts";

let day = 1;
const m = (home: string, away: string, h: number, a: number, extra: Partial<RecordMatch> = {}): RecordMatch => ({
  id: `m${day}`, status: "FULL_TIME", kickoffAt: `2026-11-${String(day++).padStart(2, "0")}T10:00:00Z`,
  homeTeamId: home, awayTeamId: away, score: { home: h, away: a }, round: "Matchday", competitionId: "c1",
  competition: { name: "Test League" }, ...extra,
});

test("no matches: empty record, no sentences", () => {
  const r = teamRecord("T", []);
  assert.equal(r.played, 0);
  assert.equal(r.streak, null);
  assert.deepEqual(recordSentences("Internationalist FC", r), []);
});

test("five straight wins after a loss", () => {
  day = 1;
  const ms = [m("T", "X", 0, 1), m("T", "X", 2, 0), m("X", "T", 0, 3), m("T", "Y", 1, 0), m("Y", "T", 1, 2), m("T", "Z", 4, 4 - 3)];
  const r = teamRecord("T", ms);
  assert.deepEqual([r.played, r.won, r.drawn, r.lost], [6, 5, 0, 1]);
  assert.deepEqual(r.streak, { kind: "won", count: 5 });
  assert.equal(recordSentences("Internationalist FC", r)[1], "Internationalist FC have won their last five recorded matches.");
});

test("ignores unfinished, other teams' and scoreless matches", () => {
  day = 1;
  const ms = [m("T", "X", 1, 0), m("A", "B", 5, 0), m("T", "X", 0, 0, { status: "SCHEDULED", score: null }), m("T", "X", 2, 2, { status: "LIVE_SECOND_HALF" })];
  const r = teamRecord("T", ms);
  assert.equal(r.played, 1);
  assert.equal(r.goalsFor, 1);
});

test("unbeaten run mixes wins and draws; finals won count as honours, drawn finals don't", () => {
  day = 1;
  const ms = [m("T", "X", 1, 1), m("T", "X", 2, 0), m("X", "T", 1, 1), m("T", "Y", 3, 1, { round: "Final", competitionId: "cup", competition: { name: "Unity Cup" } })];
  const r = teamRecord("T", ms);
  assert.equal(r.streak?.kind, "unbeaten");
  assert.equal(r.streak?.count, 4);
  assert.deepEqual(r.honours.map((h) => h.competitionName), ["Unity Cup"]);
  const s = recordSentences("Downfall FC", r);
  assert.ok(s.includes("Downfall FC are unbeaten in all four of their recorded matches."));
  assert.ok(s.includes("Downfall FC won the final of Unity Cup."));
  day = 10;
  assert.equal(teamRecord("T", [m("T", "X", 2, 2, { round: "Final" })]).honours.length, 0);
});

test("both of their matches wording", () => {
  day = 1;
  const r = teamRecord("T", [m("T", "X", 1, 0), m("T", "X", 2, 0)]);
  assert.equal(recordSentences("A", r)[1], "A have won both of their recorded matches.");
});
