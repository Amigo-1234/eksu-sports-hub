import assert from "node:assert/strict";
import { test } from "node:test";
import { groupCompetitions, type CompSummary } from "../src/lib/competition-groups.ts";

const now = Date.parse("2026-12-09T12:00:00Z");
const c = (o: Partial<CompSummary> & { name: string }): CompSummary => ({
  id: o.name, shortName: "", format: "league", teams: 8, matches: 10, played: 5, live: 0, next: null, last: null, ...o,
});

test("groups competitions", () => {
  const g = groupCompetitions(
    [
      c({ name: "Sports Directorate Friendlies — 17 Nov", matches: 4, last: "2026-11-17T10:00:00Z" }),
      c({ name: "Markazul Ginaa Novelty Match", matches: 1 }),
      c({ name: "MSSN EKSU Football League 2026/27", next: "2026-12-10T09:00:00Z" }),
      c({ name: "NLO Cup", format: "knockout", live: 1 }),
      c({ name: "Old League", last: "2026-10-01T10:00:00Z" }),
      c({ name: "EKSU Inter-Faculty Football Championship", shortName: "VC Cup", matches: 0, played: 0 }),
    ],
    now,
  );
  assert.equal(g.featured?.shortName, "VC Cup");
  assert.deepEqual(g.inSeason.map((x) => x.name), ["NLO Cup", "MSSN EKSU Football League 2026/27"]);
  assert.deepEqual(g.other.map((x) => x.name), ["Old League"]);
  assert.deepEqual(g.friendlies.map((x) => x.name), ["Sports Directorate Friendlies — 17 Nov", "Markazul Ginaa Novelty Match"]);
});

test("no VC Cup: nothing featured", () => {
  assert.equal(groupCompetitions([c({ name: "A League" })], now).featured, null);
});
