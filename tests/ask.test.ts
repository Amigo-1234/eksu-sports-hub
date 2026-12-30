/** Questions typed into Search. Run: npm run test:ai */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readQuestion } from "../src/lib/ask.ts";
import type { Competition, Team } from "../src/lib/types.ts";

const team = (id: string, name: string, shortName: string, code: string) => ({ id, name, shortName, code }) as Team;
const comp = (id: string, name: string, shortName: string) => ({ id, name, shortName }) as Competition;
const teams = [team("gal", "EKSU Galacticos FA", "EKSU GALACTICOS", "EGFA"), team("hik", "Darul Hikmah", "DARUL HIKMAH", "DHK"), team("hud", "Darul Hudah", "DARUL HUDAH", "DHD"), team("mssn", "MSSN EKSU", "MSSN EKSU", "MSEK"), team("next", "Dream FC", "DREAM FC", "DRFC")];
const comps = [
  comp("vc", "EKSU Inter-Faculty Football Championship", "VC Cup"),
  comp("ml", "MSSN EKSU Football League 2026/2027", "MSSN League"),
  comp("mf", "MSSN Friendlies 2026/27", "MSSN Friendlies"),
  comp("ens", "ENS Unity Cup 2026 — Irepodun/Ifelodun, Ekiti State", "ENS Unity Cup"),
  comp("nic", "NICESA Unity Cup", "NICESA Cup"),
];
const ask = (q: string) => {
  const r = readQuestion(q, teams, comps);
  return r && r.kind !== "player" ? [r.kind, r.teamId ?? r.competitionId ?? r.unknown] : r;
};

test("the questions from the brief", () => {
  assert.deepEqual(ask("When is EKSU Galacticos playing next?"), ["next", "gal"]);
  assert.deepEqual(ask("What was Galacticos' last result?"), ["last", "gal"]);
  assert.deepEqual(ask("Who scored in Galacticos last match?"), ["scorers", "gal"]);
  assert.deepEqual(ask("Who is leading the MSSN league?"), ["table", "ml"]);
  assert.deepEqual(ask("Show me the VC Cup groups"), ["groups", "vc"]);
  assert.deepEqual(ask("Who is the top scorer?"), ["topscorer", null]);
  assert.deepEqual(ask("What matches are happening today?"), ["today", null]);
  assert.deepEqual(ask("Tell me about Tunde Ojo"), { kind: "player", name: "tunde ojo" });
  assert.deepEqual(ask("Where can I watch the latest match highlights?"), ["highlights", null]);
});

test("spelling slips still find the team, shared names are asked about", () => {
  assert.deepEqual(ask("when do galaticos play next"), ["next", "gal"]);
  const r = readQuestion("when does Darul play next", teams, comps);
  assert.ok(r && r.kind !== "player");
  assert.equal(r.teamId, null);
  assert.deepEqual([...r.nearTeams].sort(), ["hik", "hud"]);
});

test("asking for the opponent", () => {
  assert.deepEqual(ask("who plays Galacticos"), ["next", "gal"]);
  assert.deepEqual(ask("Who are Galacticos facing?"), ["next", "gal"]);
  assert.deepEqual(ask("who did Galacticos play"), ["last", "gal"]);
  assert.deepEqual(ask("who plays Galacticos tomorrow"), ["tomorrow", "gal"]);
});

test("unknown names are reported, not swapped for another team", () => {
  assert.deepEqual(ask("when do Chelsea play next?"), ["next", "chelsea"]);
});

test("ordinary searches stay ordinary searches", () => {
  for (const q of ["", "galacticos", "Darul", "DHK", "Tunde", "Dream FC", "vc cup"]) assert.equal(ask(q), null, q);
});
