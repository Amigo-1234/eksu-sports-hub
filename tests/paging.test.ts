import assert from "node:assert/strict";
import { test } from "node:test";
import { listHref, pageCount, pageParam, pageWindow } from "../src/lib/paging.ts";
import { buildDirectory, filterPlayers, sortedPlayers, type PublicPlayer } from "../src/lib/players.ts";

test("page numbers from the address are always usable", () => {
  assert.equal(pageParam(undefined), 1);
  assert.equal(pageParam("3"), 3);
  assert.equal(pageParam(["4", "9"]), 4);
  for (const bad of ["0", "-2", "abc", "1.5", "1e9", "99999999", ""]) assert.equal(pageParam(bad), 1, bad);
});

test("page count and page window", () => {
  assert.equal(pageCount(0, 30), 1);
  assert.equal(pageCount(30, 30), 1);
  assert.equal(pageCount(31, 30), 2);
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(1, 100), [1, 2, null, 100]);
  assert.deepEqual(pageWindow(50, 100), [1, null, 49, 50, 51, null, 100]);
  assert.deepEqual(pageWindow(4, 6), [1, 2, 3, 4, 5, 6]);
});

test("list addresses keep filters and drop page 1", () => {
  assert.equal(listHref("/results", { competition: "c1", date: null, page: 1 }), "/results?competition=c1");
  assert.equal(listHref("/results", { competition: undefined, date: "2026-12-01", page: 2 }), "/results?date=2026-12-01&page=2");
  assert.equal(listHref("/players", { q: "", page: 1 }), "/players");
});

const player = (i: number, name: string, teamId = "t1"): PublicPlayer => ({
  id: `${i.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`,
  name,
  teamId,
  shirtNumber: null,
  position: null,
  captain: false,
  lastActivityAt: null,
});

test("every player appears on exactly one page, past the first 1,000", () => {
  const rows = Array.from({ length: 2350 }, (_, i) => player(i, `Player ${(i * 7919) % 2350}`));
  const list = sortedPlayers(buildDirectory(rows));
  const size = 48;
  const seen = new Set<string>();
  for (let p = 1; p <= pageCount(list.length, size); p++) for (const e of list.slice((p - 1) * size, p * size)) seen.add(e.path);
  assert.equal(seen.size, 2350);
});

test("player search ignores accents, case and word order; team filter includes second teams", () => {
  const rows = [player(1, "Adébáyò Goodnews"), player(2, "Musa Bello", "t2"), player(1, "Adébáyò Goodnews", "t2")];
  const list = sortedPlayers(buildDirectory(rows));
  const names = (o: Parameters<typeof filterPlayers>[1]) => filterPlayers(list, o).map((e) => e.player.name);
  assert.deepEqual(names({ q: "goodnews ADEBAYO" }), ["Adébáyò Goodnews"]);
  assert.deepEqual(names({ teamId: "t2" }), ["Adébáyò Goodnews", "Musa Bello"]);
  assert.deepEqual(names({ q: "!!!" }), []);
  assert.equal(names({}).length, 2);
});
