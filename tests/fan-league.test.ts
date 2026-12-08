import assert from "node:assert/strict";
import { test } from "node:test";
import { badgesFrom, rankMove, shareText, type BadgeFacts } from "../src/lib/fan/league.ts";

const none: BadgeFacts = { submitted: 0, settled: 0, correct: 0, exact: 0, best_streak: 0, vc_predictions: 0, rank_all: null, champion_of: [] };

test("new fan has no badges, with progress", () => {
  const b = badgesFrom(none);
  assert.equal(b.filter((x) => x.earned).length, 0);
  assert.equal(b.find((x) => x.id === "hat-trick")?.progress, "0/3");
});

test("badges follow the facts and come first", () => {
  const b = badgesFrom({ ...none, submitted: 6, settled: 5, correct: 5, exact: 1, best_streak: 5, vc_predictions: 2, rank_all: 3, champion_of: ["VC Cup"] });
  assert.ok(b.every((x) => x.earned));
  assert.equal(b.find((x) => x.id === "on-fire")?.progress, undefined);
  const some = badgesFrom({ ...none, submitted: 1, correct: 2, best_streak: 2 });
  assert.deepEqual(some.map((x) => x.earned), [true, false, false, false, false, false, false]);
  assert.equal(some.find((x) => x.id === "on-fire")?.progress, "2/5");
});

test("top 10 needs at least one correct result", () => {
  assert.equal(badgesFrom({ ...none, rank_all: 1 }).find((x) => x.id === "top-10")?.earned, false);
});

test("rank movement", () => {
  assert.equal(rankMove(null, 4), null);
  assert.equal(rankMove(7, 4), 3);
  assert.equal(rankMove(2, 5), -3);
  assert.equal(rankMove(3, 3), 0);
});

test("share text uses real stats only", () => {
  assert.match(shareText({ rank: 2, points: 7, participants: 40, vc: true, url: "https://x/p" }), /^I'm #2 of 40 in the EKSU VC Cup Prediction Challenge with 7 points\./);
  assert.match(shareText({ rank: null, points: 0, participants: 0, vc: false, url: "u" }), /^I'm playing the EKSU Sports Hub Prediction League\./);
});
