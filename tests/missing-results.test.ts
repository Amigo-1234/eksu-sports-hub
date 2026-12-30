/** How complete a public table or scorers list is. Run: npm run test:live */
import assert from "node:assert/strict";
import { test } from "node:test";
import { missingFromTable, missingResults, scorersNote, tableNote } from "../src/lib/missing-results.ts";

const now = Date.parse("2026-12-30T12:00:00Z");
const m = (homeTeamId: string, awayTeamId: string, kickoffAt: string, x: { round?: string; status?: "SCHEDULED" | "FULL_TIME" | "POSTPONED" } = {}) => ({ homeTeamId, awayTeamId, kickoffAt, round: x.round ?? "Week 4", status: x.status ?? "SCHEDULED" });
const rows = [{ teamId: "a" }, { teamId: "b" }, { teamId: "c" }];

test("only overdue matches between teams of the table count", () => {
  const list = [
    m("a", "b", "2026-12-20T12:00:00Z"),
    m("b", "c", "2026-12-30T10:00:00Z"), // may still be going on
    m("a", "c", "2026-12-31T12:00:00Z"),
    m("a", "c", "2026-12-10T12:00:00Z", { status: "FULL_TIME" }),
    m("b", "a", "2026-12-10T12:00:00Z", { status: "POSTPONED" }),
    m("a", "guest", "2026-12-10T12:00:00Z"),
  ];
  assert.equal(missingFromTable(rows, list, now), 1);
  assert.equal(missingResults(list, now), 2);
});

test("a fixture that was moved and played later is not missing", () => {
  const list = [m("a", "b", "2026-11-28T09:00:00Z"), m("b", "a", "2026-12-12T09:00:00Z", { status: "FULL_TIME" }), m("a", "c", "2026-12-20T09:00:00Z"), m("a", "c", "2026-12-01T09:00:00Z", { status: "FULL_TIME" })];
  assert.equal(missingFromTable(rows, list, now), 1, "only a later result explains an overdue fixture");
  assert.equal(missingResults(list, now), 1);
});

test("other groups and knockout matches never count in a group table", () => {
  const groups = [{ teamId: "a", group: "Group A" }, { teamId: "b", group: "Group A" }, { teamId: "c", group: "Group B" }];
  const at = "2026-12-20T12:00:00Z";
  assert.equal(missingFromTable(groups, [m("a", "b", at, { round: "Group A" }), m("a", "c", at), m("a", "b", at, { round: "Semi-final" }), m("a", "b", at, { round: "Final" })], now), 1);
});

test("a complete record has no note; an incomplete one says what is missing", () => {
  assert.equal(tableNote(0), null);
  assert.equal(scorersNote(0, 0), null);
  assert.equal(tableNote(1), "1 match was due but has no result yet, so this table may change.");
  assert.match(tableNote(18)!, /^18 matches were due but have no result yet/);
  assert.equal(scorersNote(4, 16), "16 recorded goals have no named scorer yet, and 4 matches that were due have no result yet, so this list may change.");
  assert.equal(scorersNote(0, 1), "1 recorded goal has no named scorer yet, so this list may change.");
});
