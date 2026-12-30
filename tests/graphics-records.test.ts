/** Line-up, table and top-scorer graphics. Run: npm run test:graphics */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  arrangementsFor, completenessText, contentKey, isPlaceholderName, lineOf, lineupBlock, lineupGroups, lineupNotes, placeStarters, playerText, rankText, scorerRecord, signed, sliceScorers, startingTitle, tableState,
  type Arrangement, type GraphicLineup, type LineupPlayer, type TableMatch,
} from "../src/lib/graphics/records.ts";
import type { MatchFacts } from "../src/lib/ai/content.ts";

const team = (name: string) => ({ name, code: "ABC", primary: "#7a1f3d", secondary: "#ffffff", crest: null });
const facts: MatchFacts = { home: "A", away: "B", competition: "Cup", round: "", date: "Saturday 2 January 2027", kickoff: "16:00", venue: null, status: "SCHEDULED", score: null, halfTime: null, goals: [] };
const spot = (position: string, x: number, y: number, i: number): LineupPlayer => ({ number: i + 1, name: `Real Name ${"ABCDEFGHIJK"[i]}`, position, x, y, captain: i === 5, goalkeeper: i === 0 });
const S433: [string, number, number][] = [["GK", 50, 92], ["RB", 85, 72], ["CB", 62, 76], ["CB", 38, 76], ["LB", 15, 72], ["CM", 72, 50], ["CM", 50, 54], ["CM", 28, 50], ["RW", 82, 24], ["ST", 50, 16], ["LW", 18, 24]];
const eleven = S433.map(([p, x, y], i) => spot(p, x, y, i));
const l: GraphicLineup = { matchId: "m1", side: "home", status: "CONFIRMED", facts, team: team("A"), opponent: team("B"), formation: "4-3-3", starters: eleven, subs: [] };
const bare = eleven.map((p) => ({ ...p, x: null, y: null }));
const shape: Arrangement = { code: "4-3-3", slots: S433.map(([position, x, y]) => ({ position, x, y })) };

test("only a confirmed line-up with real players can become a picture", () => {
  assert.equal(lineupBlock(l), null);
  const draft = lineupBlock({ ...l, status: "DRAFT", starters: [] })!;
  assert.match(draft.why, /draft/);
  assert.equal(draft.href, "/admin/matches/m1/lineup/home");
  assert.match(lineupBlock({ ...l, status: "MISSING", starters: [] })!.why, /No line-up/);
  assert.match(lineupBlock({ ...l, starters: eleven.map((p, i) => ({ ...p, name: `F8 Player ${i + 1}` })) })!.why, /stand-in/);
  assert.match(lineupBlock({ ...l, facts: { ...facts, status: "POSTPONED" } })!.why, /postponed/);
  assert.ok(lineupBlock({ ...l, facts: { ...facts, status: "FULL_TIME", walkover: true } as MatchFacts }));
});

test("missing names and numbers are said, never invented", () => {
  const p = eleven[3];
  assert.equal(playerText({ ...p, name: null }), "No. 4");
  assert.equal(playerText({ ...p, name: "EKSUTH FC Player 1" }), "No. 4");
  assert.equal(playerText({ ...p, name: null, number: null }), "Not named");
  assert.equal(isPlaceholderName("Player Adebayo"), false);
  for (const n of ["EKSUTH FC Player", "EKSUTH FC Player 1", "F8 Player 12"]) assert.equal(isPlaceholderName(n), true);
  assert.deepEqual(lineupNotes(l), []);
  assert.equal(lineupNotes({ ...l, starters: [{ ...p, number: null }, ...eleven.slice(1)] }).length, 1);
  assert.match(lineupNotes({ ...l, starters: eleven.slice(0, 9) })[0].text, /9 of 11/);
  assert.equal(startingTitle(11), "Starting XI");
  assert.equal(startingTitle(6), "Starting six");
});

test("groups need every position", () => {
  assert.deepEqual(lineupGroups(eleven)!.map((g) => [g.line, g.players.length]), [["GK", 1], ["DF", 4], ["MF", 3], ["FW", 3]]);
  assert.equal(lineupGroups([...eleven.slice(1), { ...eleven[0], goalkeeper: false, position: null }]), null);
  assert.equal(lineOf({ position: "LWB", goalkeeper: false }), "DF");
  assert.equal(lineOf({ position: "CAM", goalkeeper: false }), "MF");
});

test("recorded places are used as they are; an arrangement is only for sheets without any", () => {
  assert.deepEqual(placeStarters(l, null)!.map((s) => [s.x, s.y]), S433.map(([, x, y]) => [x, y]));
  // A chosen shape never overrides recorded places.
  assert.equal(placeStarters(l, { code: "x", slots: shape.slots.map((s) => ({ ...s, x: 1 })) })![0].x, 50);
  assert.equal(placeStarters({ ...l, starters: bare }, null), null);
  const placed = placeStarters({ ...l, starters: bare }, shape)!;
  assert.equal(placed.length, 11);
  assert.equal(new Set(placed.map((s) => s.player.number)).size, 11);
  assert.equal(placed[0].player.goalkeeper, true);
  assert.equal(arrangementsFor({ ...l, starters: bare.slice(0, 6) }, [shape]).length, 0);
  assert.equal(placeStarters({ ...l, starters: bare.slice(0, 10) }, shape), null);
});

/* ---------------------------------- table ---------------------------------- */
const NOW = Date.parse("2026-12-30T12:00:00Z");
const row = (id: string, played: number) => ({ team: { id, ...team(id) }, played });
const m = (home: string, away: string, status = "FT", at = "2026-12-20T15:00:00Z"): TableMatch => ({ home, away, status, at });

test("table status: before, provisional, final", () => {
  const three = (n: number) => [row("a", n), row("b", n), row("c", n)];
  const done = [m("a", "b"), m("b", "c"), m("a", "c")];
  assert.equal(tableState(three(0), [], NOW).phase, "NOT_STARTED");
  assert.deepEqual(tableState(three(2), done, NOW), { phase: "FINAL", label: "Final table", notes: [] });
  // Another group's match changes nothing.
  assert.equal(tableState(three(2), [...done, m("x", "y", "SCHEDULED")], NOW).phase, "FINAL");
  assert.equal(tableState(three(2), done, NOW, true).phase, "PROVISIONAL");
  assert.equal(tableState([row("a", 1), row("b", 1), row("c", 0)], [done[0]], NOW).phase, "PROVISIONAL");
  const late = tableState([row("a", 1), row("b", 1), row("c", 0)], [done[0], m("b", "c", "SCHEDULED")], NOW);
  assert.equal(late.label, "Provisional · 1 result missing");
  // Standings that disagree with the finished matches are flagged.
  assert.match(tableState(three(3), done, NOW).notes[0], /Recompute/);
});

test("ties and signs", () => {
  const ranks = [{ rank: 1 }, { rank: 2 }, { rank: 3 }, { rank: 3 }];
  assert.deepEqual(ranks.map((r) => rankText(r.rank, ranks)), ["1", "2", "=3", "=3"]);
  assert.deepEqual([signed(3), signed(0), signed(-2)], ["+3", "0", "−2"]);
});

/* --------------------------------- scorers --------------------------------- */
const s = (rank: number, name: string | null, goals: number) => ({ rank, name, goals, team: { id: "a", ...team("A") } });

test("stand-ins are left out and goals without a scorer are counted", () => {
  const r = scorerRecord([s(1, "Ade", 3), s(2, "A Player 1", 2), s(3, null, 1)], 10, 1);
  assert.deepEqual(r.rows.map((x) => x.name), ["Ade"]);
  assert.equal(r.unnamed, 6);
  assert.equal(scorerRecord([s(1, "Ade", 3)], 3, 0).unnamed, 0);
  assert.equal(completenessText(0), null);
  assert.match(completenessText(1)!, /^1 goal in this competition has/);
});

test("a tie cut by the limit is said", () => {
  const rows = [s(1, "A", 4), s(2, "B", 2), s(2, "C", 2), s(2, "D", 2), s(5, "E", 1)].map((x) => ({ ...x, name: x.name! }));
  assert.equal(sliceScorers(rows, 3).more, "1 more player level on 2 goals");
  assert.equal(sliceScorers(rows, 4).more, null);
  assert.equal(sliceScorers(rows, 10).shown.length, 5);
});

test("the reading time alone does not make a preview old", () => {
  assert.equal(contentKey({ a: 1, asOf: "x" }), contentKey({ a: 1, asOf: "y" }));
  assert.notEqual(contentKey({ a: 1, asOf: "x" }), contentKey({ a: 2, asOf: "x" }));
});
