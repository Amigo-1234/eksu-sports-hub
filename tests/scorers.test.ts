/** Goals waiting for a scorer, and the photo permission message. Run: npm run test:graphics */
import assert from "node:assert/strict";
import { test } from "node:test";
import { photoRequest } from "../src/lib/admin/photo-request.ts";
import { openMatches, realPlayers, type RawGoal, type RawMatch } from "../src/lib/admin/scorers.ts";

const m = (id: string, at: string, note: string | null = null): RawMatch => ({ id, at, note, competition: "Cup", home: { id: "h", name: "Home" }, away: { id: "a", name: "Away" }, score: { home: 2, away: 1 } });
const g = (id: string, match_id: string, team_id: string, minute: number, x: Partial<RawGoal> = {}): RawGoal => ({ id, match_id, team_id, type: "GOAL", minute, minute_extra: null, name: null, ...x });
const p = (id: string, shirt_number: number, name: string | null, placeholder = false) => ({ player_id: id, shirt_number, name, placeholder });

test("stand-ins and unnamed players cannot be chosen", () => {
  assert.deepEqual(realPlayers([p("1", 9, "Samad"), p("2", 4, "F8 Player 4"), p("3", 5, "Test", true), p("4", 6, null), p("5", 2, " Ade ")]).map((x) => x.name), ["Ade", "Samad"]);
});

test("goals are grouped by match, newest first, in minute order", () => {
  const r = openMatches([g("1", "x", "h", 80), g("2", "x", "a", 10), g("2", "x", "a", 10), g("3", "y", "h", 45, { minute_extra: 2, type: "OWN_GOAL", name: "F8 Player 1" })], [m("x", "2026-12-01"), m("y", "2026-12-05"), m("z", "2026-12-09")], () => undefined, () => undefined);
  assert.deepEqual(r.map((x) => x.id), ["y", "x"]);
  assert.deepEqual(r[1].goals.map((x) => [x.id, x.side]), [["2", "away"], ["1", "home"]]);
  assert.deepEqual(r[0].goals[0], { id: "3", side: "home", minute: "45+2'", kind: "OWN_GOAL", standIn: "F8 Player 1" });
  assert.deepEqual(r[0].players, { home: [], away: [] });
});

test("the confirmed line-up is used when there is one, otherwise the squad", () => {
  const [r] = openMatches([g("1", "x", "h", 5)], [m("x", "2026-12-01", "Final score reported. Scorers were not reported.")], (_, t) => (t === "h" ? [p("1", 9, "On Sheet")] : undefined), () => [p("2", 7, "In Squad")]);
  assert.deepEqual([r.players.home[0].name, r.players.away[0].name], ["On Sheet", "In Squad"]);
  assert.equal(r.unknown, true);
});

test("the permission message covers choice, minors and withdrawal", () => {
  const t = photoRequest("Samad Bello", "EKSU Galacticos FA");
  assert.match(t, /^Hello Samad Bello\. /);
  for (const part of [/I agree/, /under 18/, /change your mind/, /EKSU Galacticos FA/]) assert.match(t, part);
  assert.match(photoRequest(null, "X"), /^Hello\. /);
});
