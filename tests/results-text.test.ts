/** Pasted results. Run: npm run test:graphics */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readResults, type PendingResult } from "../src/lib/admin/results-text.ts";

const t = (id: string, name: string, short_name = name) => ({ id, name, short_name, code: id.toUpperCase() });
const [sun, sho, hik, hud, gal] = [t("sun", "Darul Sunah"), t("sho", "Shonibare"), t("hik", "Darul Hikmah"), t("hud", "Darul Hudah"), t("gal", "EKSU Galacticos FA", "Galacticos")];
const f = (id: string, home: typeof sun, away: typeof sun): PendingResult => ({ id, at: "2026-12-26T11:00:00Z", competition: "MSSN League", round: "Week 6", home, away });
const pending = [f("m1", sun, sho), f("m2", hik, hud), f("m3", gal, sho)];

test("scores go to the right side, whichever team is written first", () => {
  assert.deepEqual(readResults("Darul Sunah 2-1 Shonibare", pending).scores, { m1: { home: 2, away: 1 } });
  assert.deepEqual(readResults("*SHONIBARE* 0 - 3 Darul Sunah FT", pending).scores, { m1: { home: 3, away: 0 } });
  assert.deepEqual(readResults("1. Darul Hikmah 1:1 Darul Hudah (friendly)\nGalacticos 4–0 Shonibare", pending).scores, { m2: { home: 1, away: 1 }, m3: { home: 4, away: 0 } });
});

test("anything uncertain is reported, not guessed", () => {
  const r = readResults("Good evening all\nRoms 2-0 Fountain\nDarul Sunah 1-0 Darul Hikmah\nKick-off 4:30 pm", pending);
  assert.deepEqual(r.scores, {});
  assert.equal(r.unread.length, 3);
  const twice = readResults("Darul Sunah 2-1 Shonibare\nDarul Sunah 2-2 Shonibare", pending);
  assert.deepEqual(twice.scores, {});
  assert.match(twice.unread[0].why, /two different/);
  const both = readResults("Darul Sunah 2-1 Shonibare", [...pending, f("m4", sho, sun)]);
  assert.deepEqual(both.scores, {});
  assert.match(both.unread[0].why, /more than one/);
});
