import assert from "node:assert/strict";
import { test } from "node:test";
import { applyLiveMatches } from "../src/lib/live-standings.ts";
import type { StandingRow } from "../src/lib/types.ts";

const team = (id: string) => ({ id, name: id, shortName: id, code: id, kind: "faculty", category: "men", colors: { primary: "#000", secondary: "#fff" } }) as unknown as StandingRow["team"];
const row = (id: string, position: number, extra: Partial<StandingRow> = {}): StandingRow => ({
  competitionId: "c", teamId: id, position, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0, form: [], team: team(id), ...extra,
});
const match = (home: string, away: string, h: number, a: number, status = "LIVE_FIRST_HALF") =>
  ({ id: `${home}-${away}`, competitionId: "c", homeTeamId: home, awayTeamId: away, status, score: { home: h, away: a } }) as never;

test("the team winning a live match goes top, the loser drops, with movement", () => {
  const rows = [row("A", 1), row("B", 2), row("C", 3), row("D", 4)];
  const out = applyLiveMatches(rows, [match("D", "A", 2, 1)]);
  assert.deepEqual(out.map((r) => r.teamId), ["D", "B", "C", "A"]);
  const d = out[0];
  assert.equal(d.points, 3);
  assert.equal(d.played, 1);
  assert.equal(d.goalDifference, 1);
  assert.equal(d.movement, 3);
  assert.deepEqual(d.live, { matchId: "D-A", outcome: "W", goalsFor: 2, goalsAgainst: 1 });
  assert.equal(out[3].live?.outcome, "L");
  assert.equal(out[3].movement, -3);
  assert.equal(out[1].live, undefined);
  assert.equal(out[1].movement, undefined);
  assert.deepEqual(out.map((r) => r.position), [1, 2, 3, 4]);
});

test("a live draw adds one point each; half-time counts as in play", () => {
  const out = applyLiveMatches([row("A", 1), row("B", 2), row("C", 3)], [match("B", "C", 1, 1, "HALF_TIME")]);
  assert.deepEqual(out.map((r) => [r.teamId, r.points]), [["B", 1], ["C", 1], ["A", 0]]);
});

test("completed points still count, and finished or scheduled matches are ignored", () => {
  const rows = [row("A", 1, { played: 1, won: 1, points: 3, goalsFor: 3, goalDifference: 3 }), row("B", 2), row("C", 3)];
  const out = applyLiveMatches(rows, [match("B", "C", 1, 0), match("A", "B", 0, 5, "FULL_TIME"), match("C", "A", 9, 0, "SCHEDULED")]);
  assert.deepEqual(out.map((r) => r.teamId), ["A", "B", "C"]);
  assert.equal(out[0].live, undefined);
});

test("no live matches: tied ranks become 1, 2, 3…; group tables are numbered within each group and not re-ranked", () => {
  const tied = [row("A", 1, { points: 3 }), row("B", 2, { points: 1 }), row("C", 2, { points: 1 }), row("D", 4), row("E", 4), row("F", 4)];
  assert.deepEqual(applyLiveMatches(tied, []).map((r) => r.position), [1, 2, 3, 4, 5, 6]);
  const groups = [row("A", 1), row("B", 1), row("C", 1), row("D", 1), row("E", 2)];
  // Positions that never decrease are one table; a drop (2 → 1) starts a new group.
  const two = [row("A", 1), row("B", 2), row("C", 2), row("D", 1), row("E", 2), row("F", 2)];
  assert.deepEqual(applyLiveMatches(two, [match("B", "A", 3, 0)]).map((r) => [r.teamId, r.position]),
    [["A", 1], ["B", 2], ["C", 3], ["D", 1], ["E", 2], ["F", 3]]);
  assert.deepEqual(applyLiveMatches(groups, []).map((r) => r.position), [1, 2, 3, 4, 5]);
});

test("start of a season: every team on rank 1, the live winner goes top and the loser bottom", () => {
  const rows = ["A", "B", "C", "D", "E"].map((id) => row(id, 1));
  const out = applyLiveMatches(rows, [match("E", "B", 2, 1, "LIVE_SECOND_HALF")]);
  assert.deepEqual(out.map((r) => [r.teamId, r.position]), [["E", 1], ["A", 2], ["C", 3], ["D", 4], ["B", 5]]);
  assert.equal(out[0].live?.outcome, "W");
  assert.equal(out[0].movement, 4);
  assert.equal(out[4].movement, -3);
});

test("group tables: numbered within each group and never re-ranked live", async () => {
  const { groupStandings, ownGroup } = await import("../src/lib/standings-views.ts");
  // Group B: four teams level on 0 points all share rank 1 in the stored table.
  const rows = [
    row("gal", 1, { group: "Group A", points: 3 }),
    row("adu", 2, { group: "Group A", points: 3 }),
    row("ade", 3, { group: "Group A" }),
    row("agb", 1, { group: "Group B" }),
    row("bel", 1, { group: "Group B" }),
    row("del", 1, { group: "Group B" }),
    row("ige", 1, { group: "Group B" }),
  ];
  const out = applyLiveMatches(rows, [match("ade", "gal", 2, 0)]);
  assert.deepEqual(out.map((r) => `${r.group}:${r.position}:${r.teamId}`), [
    "Group A:1:gal", "Group A:2:adu", "Group A:3:ade",
    "Group B:1:agb", "Group B:2:bel", "Group B:3:del", "Group B:4:ige",
  ]);
  assert.equal(out[0].points, 3, "no live points in group tables");
  const groups = groupStandings(out);
  assert.deepEqual(groups.map((g) => [g.name, g.rows.length]), [["Group A", 3], ["Group B", 4]]);
  assert.deepEqual(ownGroup(out, "bel").map((r) => r.teamId), ["agb", "bel", "del", "ige"]);
  // A single-table league is unchanged.
  const league = [row("x", 1), row("y", 2)];
  assert.deepEqual(groupStandings(league), [{ rows: league }]);
  assert.equal(ownGroup(league, "y"), league);
});
