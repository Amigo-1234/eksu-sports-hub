/** Postponing several matches and setting new dates. Run: npm run test:admin */
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDates, upTo, type BookedMatch, type BreakMatch } from "../src/lib/admin/league-break.ts";

const now = Date.parse("2026-12-30T12:00:00Z");
const m = (id: string, at: string, home = "a", away = "b", x: Partial<BreakMatch> = {}): BreakMatch => ({ id, at, status: "SCHEDULED", round: null, home: { id: home, name: `Team ${home}` }, away: { id: away, name: `Team ${away}` }, venueId: null, note: null, ...x });

test("matches up to a day are chosen; overdue, later and postponed ones are not", () => {
  const rows = [m("overdue", "2026-12-26T09:00:00Z"), m("in", "2026-12-31T09:00:00Z"), m("lastMinute", "2027-01-02T22:30:00Z"), m("nextCampusDay", "2027-01-02T23:30:00Z"), m("off", "2026-12-31T09:00:00Z", "a", "b", { status: "POSTPONED" })];
  assert.deepEqual(upTo(rows, "2027-01-02", now), ["in", "lastMinute"]);
});

const p = (id: string, home: string, away: string, venueId: string | null = null) => m(id, "2026-12-31T09:00:00Z", home, away, { status: "POSTPONED", venueId });

test("empty dates are left out; past and incomplete dates stop saving", () => {
  const r = checkDates([p("1", "a", "b"), p("2", "c", "d"), p("3", "e", "f")], { "1": "2026-12-30T10:00", "2": "2027-01", "3": "" }, [], now);
  assert.match(r["1"].error!, /future/);
  assert.match(r["2"].error!, /full date/);
  assert.equal(r["3"], undefined);
});

test("a good date is campus time and has no warning", () => {
  assert.deepEqual(checkDates([p("1", "a", "b")], { "1": "2027-01-21T10:00" }, [], now)["1"], { iso: "2027-01-21T09:00:00.000Z", error: null, warnings: [] });
});

test("clashes are found among the new dates and with any scheduled match", () => {
  const booked: BookedMatch[] = [{ id: "cup", at: "2027-01-21T15:00:00Z", label: "Cup tie", teams: ["c", "z"], venueId: null }, { id: "ground", at: "2027-01-22T09:00:00Z", label: "Other game", teams: ["y", "z"], venueId: "v" }];
  const r = checkDates([p("1", "a", "b"), p("2", "a", "c"), p("3", "e", "f", "v")], { "1": "2027-01-21T10:00", "2": "2027-01-21T12:00", "3": "2027-01-22T10:00" }, booked, now);
  assert.equal(r["1"].warnings.length, 1);
  assert.equal(r["2"].warnings.length, 2);
  assert.match(r["2"].warnings.join(" "), /Team c has another match that day: Cup tie/);
  assert.match(r["3"].warnings[0], /Same ground and time as Other game/);
});

test("a night kick-off is questioned", () => {
  assert.match(checkDates([p("1", "a", "b")], { "1": "2027-01-21T22:00" }, [], now)["1"].warnings[0], /Unusual/);
});
