import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast, glow, keeperKit, luminance, readableOn, teamKit } from "../src/lib/colors.ts";
import { addDays, dayRange, validDay } from "../src/lib/days.ts";
import { spotlightMatches, startsIn } from "../src/lib/spotlight.ts";

test("shirt numbers can always be read on the shirt", () => {
  for (const primary of ["#ffffff", "#ffff00", "#000000", "#761530", "#1f5638", "#f8b52f", "#38bdf8", "#808080"])
    for (const secondary of ["#ffffff", "#000000", "#ffff00", primary]) {
      const k = teamKit({ primary, secondary });
      assert.ok(contrast(k.body, k.number) >= 3.5, `${primary}/${secondary} -> ${k.number}`);
    }
});

test("a team's own second colour is kept when readable", () => {
  assert.equal(readableOn("#761530", "#f8b52f"), "#f8b52f");
  assert.equal(readableOn("#ffffff", "#ffff00"), "#111111");
});

test("goalkeepers never wear the outfield colour", () => {
  assert.notEqual(keeperKit({ primary: "#f8b52f" }).body, keeperKit({ primary: "#761530" }).body);
  for (const p of ["#f8b52f", "#761530"]) assert.ok(contrast(keeperKit({ primary: p }).body, keeperKit({ primary: p }).number) >= 4.5);
});

test("scoreboard glow keeps light text readable for any team colour", () => {
  for (const c of ["#ffffff", "#ffff00", "#00ff00", "#761530", "#000", "not-a-colour"]) {
    assert.ok(luminance(glow(c)) <= 0.0701, c);
    assert.ok(contrast(glow(c), "#f3f4f6") >= 7, c);
  }
});

test("validDay accepts only real dates", () => {
  assert.equal(validDay("2026-12-28"), "2026-12-28");
  for (const bad of [undefined, "", "2026-02-31", "2026-13-01", "28-12-2026", "2026-12-28x"]) assert.equal(validDay(bad), null);
});

test("day strip: a week each way, across a year end", () => {
  const days = dayRange("2026-12-28", "2026-12-28", [], 7);
  assert.equal(days.length, 15);
  assert.equal(days[0], "2026-12-21");
  assert.equal(days[14], "2027-01-04");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("day strip: an address far outside the season does not lead to more empty days", () => {
  assert.deepEqual(dayRange("2040-01-01", "2026-12-28", ["2026-10-01", "2027-01-10"], 7), ["2040-01-01"]);
});

const mk = (id: string, status: string, kickoffAt = "2026-12-31T09:00:00Z") => ({ id, status, kickoffAt, score: status === "FULL_TIME" ? { home: 1, away: 0 } : null }) as never;

test("home spotlight: live first, no repeats, featured match left out, no result-less matches", () => {
  const ids = spotlightMatches([mk("l", "HALF_TIME")], [mk("f", "SCHEDULED"), mk("p", "POSTPONED"), mk("n", "SCHEDULED")], [mk("x", "SCHEDULED"), mk("r", "FULL_TIME")], "f").map((m) => m.id);
  assert.deepEqual(ids, ["l", "n", "r"]);
});

test("startsIn counts campus days, not blocks of 24 hours", () => {
  const now = Date.parse("2026-12-28T21:00:00Z"); // 22:00 WAT
  assert.equal(startsIn("2026-12-31T09:00:00Z", now), "Starts in 3 days");
  assert.equal(startsIn("2026-12-29T15:00:00Z", now), "Tomorrow");
  assert.equal(startsIn("2026-12-28T22:30:00Z", now), "Starts in 1 h 30 min");
  assert.equal(startsIn("2026-12-28T21:20:00Z", now), "Starts in 20 min");
  assert.equal(startsIn("2026-12-28T20:59:00Z", now), "Kick-off time");
});
