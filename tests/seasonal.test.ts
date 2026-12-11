import { test } from "node:test";
import assert from "node:assert/strict";
import { christmasActive, CHRISTMAS_END, CHRISTMAS_START } from "../src/lib/seasonal.ts";

test("christmas decorations follow the WAT date window", () => {
  assert.equal(christmasActive(CHRISTMAS_START - 1), false);
  assert.equal(christmasActive(CHRISTMAS_START), true);
  assert.equal(christmasActive(Date.parse("2026-12-25T12:00:00Z")), true);
  assert.equal(christmasActive(CHRISTMAS_END - 1), true);
  assert.equal(christmasActive(CHRISTMAS_END), false);
});

test("env override forces it on or off", () => {
  assert.equal(christmasActive(Date.parse("2027-03-01T00:00:00Z"), "on"), true);
  assert.equal(christmasActive(Date.parse("2026-12-25T12:00:00Z"), " OFF "), false);
  assert.equal(christmasActive(Date.parse("2026-12-25T12:00:00Z"), "nonsense"), true);
});
