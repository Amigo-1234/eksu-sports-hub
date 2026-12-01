/** Matchday V2 operator commands: name the scorer later, match statistics. Run: npm run test:matchday */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, computeScore, type CommandInput } from "../src/lib/operator/engine.ts";
import { initialClock } from "../src/lib/operator/clock.ts";
import type { OpMatchState } from "../src/lib/operator/types.ts";

const T0 = Date.UTC(2026, 11, 1, 9, 0, 0);
let n = 0;
const newId = () => `id-${++n}`;
const run = (s: OpMatchState, input: CommandInput, now = T0 + 60_000): OpMatchState => {
  const r = applyCommand(s, input, { now, newId, intentId: newId() });
  assert.ok(r.ok, `expected ${input.command} to succeed: ${!r.ok ? r.reason : ""}`);
  return r.state;
};
const rejected = (s: OpMatchState, input: CommandInput) => {
  const r = applyCommand(s, input, { now: T0 + 60_000, newId, intentId: null });
  assert.equal(r.ok, false);
  return (r as { reason: string }).reason;
};
const started = (): OpMatchState => run({ matchId: "m", phase: "SCHEDULED", clock: initialClock(), events: [], log: [], version: 0 }, { command: "START_MATCH" }, T0);

test("goal now, scorer later: same event, score unchanged", () => {
  let s = run(started(), { command: "RECORD_EVENT", event: { type: "GOAL", side: "home", shirt: null } });
  const id = s.events[0].id;
  assert.deepEqual(computeScore(s), { home: 1, away: 0 });
  s = run(s, { command: "ASSIGN_PLAYER", eventId: id, shirt: 9 });
  assert.equal(s.events.length, 1);
  assert.equal(s.events[0].shirt, 9);
  assert.deepEqual(computeScore(s), { home: 1, away: 0 });
  s = run(s, { command: "ASSIGN_PLAYER", eventId: id, shirt: null });
  assert.equal(s.events[0].shirt, null, "can be cleared back to unknown");
});

test("cards cannot be re-assigned; undone goals cannot be named", () => {
  let s = run(started(), { command: "RECORD_EVENT", event: { type: "YELLOW_CARD", side: "away", shirt: 4 } });
  assert.match(rejected(s, { command: "ASSIGN_PLAYER", eventId: s.events[0].id, shirt: 5 }), /Undo/);
  s = run(s, { command: "RECORD_EVENT", event: { type: "GOAL", side: "away", shirt: null } }, T0 + 120_000);
  const goal = s.events[1].id;
  s = run(s, { command: "VOID_EVENT", eventId: goal, reason: "Disallowed" });
  assert.match(rejected(s, { command: "ASSIGN_PLAYER", eventId: goal, shirt: 9 }), /undone/);
});

test("naming a scorer still works after full-time", () => {
  let s = run(started(), { command: "RECORD_EVENT", event: { type: "OWN_GOAL", side: "away", shirt: null } });
  s = run(s, { command: "END_PERIOD" });
  s = run(s, { command: "START_PERIOD" });
  s = run(s, { command: "FINALISE_MATCH", confirmedScore: { home: 1, away: 0 } });
  s = run(s, { command: "ASSIGN_PLAYER", eventId: s.events[0].id, shirt: 3 });
  assert.equal(s.events[0].shirt, 3);
  assert.match(rejected(s, { command: "RECORD_STAT", side: "home", stat: "corners", delta: 1 }), /full-time/i);
});

test("statistics: unrecorded stays undefined, never below zero", () => {
  let s = started();
  assert.equal(s.stats, undefined);
  s = run(s, { command: "RECORD_STAT", side: "home", stat: "corners", delta: 1 });
  s = run(s, { command: "RECORD_STAT", side: "home", stat: "corners", delta: 1 });
  s = run(s, { command: "RECORD_STAT", side: "away", stat: "fouls", delta: -1 });
  assert.equal(s.stats?.home.corners, 2);
  assert.equal(s.stats?.away.fouls, 0);
  assert.equal(s.stats?.home.shots_on, undefined, "untracked stays unavailable");
});

import { autoFill, isProvisionalName, type LineupEditorState } from "../src/lib/lineup.ts";

test("auto-fill: goalkeeper first, formation filled by shirt, rest on the bench", () => {
  const slots = [{ position: "GK", x: 50, y: 95 }, ...Array.from({ length: 10 }, (_, i) => ({ position: "MF", x: i * 10, y: 50 }))];
  const squad = Array.from({ length: 18 }, (_, i) => ({
    player_id: `p${i + 1}`, name: `F8 Player ${i + 1}`, shirt_number: i + 1, position: null, captain: false, eligibility: "CLEARED" as const,
  }));
  const state: Pick<LineupEditorState, "formations" | "rules" | "squad"> = {
    formations: [{ code: "4-3-3", name: "4-3-3", slots }],
    rules: { min_starters: 7, max_starters: 11, max_substitutes: 5 },
    squad,
  };
  const d = autoFill({ formation: null, picks: {}, captain: null }, state);
  assert.equal(d.formation, "4-3-3");
  assert.deepEqual(d.picks.p1, { role: "STARTER", slot: 0 }, "No. 1 in goal");
  assert.equal(Object.values(d.picks).filter((p) => p.role === "STARTER").length, 11);
  assert.equal(Object.values(d.picks).filter((p) => p.role === "SUBSTITUTE").length, 5, "bench limited by the rules");
  assert.ok(isProvisionalName("F8 Player 12") && !isProvisionalName("Abdul Player"));
});

import { draftFromLast } from "../src/lib/lineup.ts";

test("use last line-up: same formation, nearest slots, bench; missing players left out", () => {
  const slots = [{ position: "GK", x: 50, y: 95 }, { position: "DF", x: 20, y: 75 }, { position: "FW", x: 50, y: 15 }];
  const squad = [1, 4, 9, 12].map((n) => ({ player_id: `p${n}`, name: `P${n}`, shirt_number: n, position: null, captain: false, eligibility: "CLEARED" as const }));
  const d = draftFromLast(
    {
      formation: "T",
      players: [
        { shirt: 9, role: "STARTER", x: 48, y: 12, captain: true },
        { shirt: 1, role: "STARTER", x: 50, y: 96, captain: false },
        { shirt: 7, role: "STARTER", x: 20, y: 76, captain: false }, // left the squad
        { shirt: 12, role: "SUBSTITUTE", x: null, y: null, captain: false },
      ],
    },
    { formations: [{ code: "T", name: "T", slots }], rules: { min_starters: 1, max_starters: 3, max_substitutes: 5 }, squad },
  );
  assert.deepEqual(d.picks.p9, { role: "STARTER", slot: 2 });
  assert.deepEqual(d.picks.p1, { role: "STARTER", slot: 0 });
  assert.equal(d.picks.p4, undefined, "not in last line-up: not picked");
  assert.deepEqual(d.picks.p12, { role: "SUBSTITUTE", slot: null });
  assert.equal(d.captain, "p9");
});

test("assists: on open-play goals only, never the scorer, clearable", () => {
  let s = run(started(), { command: "RECORD_EVENT", event: { type: "GOAL", side: "home", shirt: 9 } });
  const id = s.events[0].id;
  s = run(s, { command: "ASSIGN_ASSIST", eventId: id, shirt: 7 });
  assert.equal(s.events[0].assist, 7);
  assert.match(rejected(s, { command: "ASSIGN_ASSIST", eventId: id, shirt: 9 }), /own goal/);
  assert.match(rejected(s, { command: "ASSIGN_PLAYER", eventId: id, shirt: 7 }), /already the assist/);
  s = run(s, { command: "ASSIGN_ASSIST", eventId: id, shirt: null });
  assert.equal(s.events[0].assist, null);
  s = run(s, { command: "RECORD_EVENT", event: { type: "PENALTY_GOAL", side: "home", shirt: 10 } }, T0 + 200_000);
  assert.match(rejected(s, { command: "ASSIGN_ASSIST", eventId: s.events[1].id, shirt: 7 }), /open play/);
});

import { isNoResult } from "../src/lib/status.ts";

test("no result: scheduled matches 3h+ past kick-off only", () => {
  const now = Date.UTC(2026, 11, 1, 12, 0, 0);
  const at = (h: number) => new Date(now - h * 3_600_000).toISOString();
  assert.equal(isNoResult({ status: "SCHEDULED", kickoffAt: at(4) }, now), true);
  assert.equal(isNoResult({ status: "SCHEDULED", kickoffAt: at(1) }, now), false, "may still be about to start / being set up");
  assert.equal(isNoResult({ status: "SCHEDULED", kickoffAt: at(-24) }, now), false, "future");
  assert.equal(isNoResult({ status: "FULL_TIME", kickoffAt: at(30) }, now), false);
  assert.equal(isNoResult({ status: "POSTPONED", kickoffAt: at(30) }, now), false);
});
