import assert from "node:assert/strict";
import { test } from "node:test";
import { FEATURED_MATCH, parseFeaturedSetting, resolveFeatured } from "../src/lib/featured-match.ts";
import { crestOf } from "../src/lib/crests.ts";

const ID = "0969369f-59f0-452b-ab15-e01c89b16c22";

test("admin setting wins once it exists; built-in until then", () => {
  assert.equal(resolveFeatured(undefined), FEATURED_MATCH);
  assert.equal(resolveFeatured(null), null);
  assert.deepEqual(resolveFeatured({ matchId: ID, kicker: "VC Cup Final" }), { matchId: ID, kicker: "VC Cup Final", hideAfterHours: 4 });
});

test("bad settings are ignored safely", () => {
  assert.equal(parseFeaturedSetting({ matchId: "nope" }), null);
  assert.equal(parseFeaturedSetting("x"), null);
  const p = parseFeaturedSetting({ matchId: ID, kicker: "  ", hideAfterHours: 999, storyId: "<script>" })!;
  assert.equal(p.kicker, "Matchday Countdown");
  assert.equal(p.hideAfterHours, 4);
  assert.equal(p.storyId, undefined);
  assert.equal(parseFeaturedSetting({ matchId: ID, kicker: "x".repeat(80) })!.kicker.length, 60);
});

test("uploaded crest beats the built-in file", () => {
  const galacticos = "ad5919a6-4531-49cd-8513-ab4a75826a54";
  assert.equal(crestOf({ id: galacticos }), "/crests/eksu-galacticos-fc-2.png");
  assert.equal(crestOf({ id: galacticos, crest: "https://x.supabase.co/a.png" }), "https://x.supabase.co/a.png");
  assert.equal(crestOf({ id: "00000000-0000-0000-0000-000000000000" }), undefined);
});

test("poll percentages always add up to 100", async () => {
  const { percentages } = await import("../src/lib/fan/league.ts");
  assert.deepEqual(percentages([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(percentages([0, 0]), [0, 0]);
  assert.deepEqual(percentages([3, 1]), [75, 25]);
  assert.equal(percentages([7, 5, 2, 9]).reduce((a, b) => a + b, 0), 100);
});
