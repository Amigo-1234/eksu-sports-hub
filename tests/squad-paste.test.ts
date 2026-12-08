import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSquadPaste, squadPasteIssues } from "../src/lib/admin/squad-paste.ts";

test("WhatsApp list with position headings", () => {
  const { players } = parseSquadPaste(`GK: Jonhnson Emmanuel
DF: Taiwo Adetunyi, Ogungbemi DesmondAyomide (C)
Midfielders
Ade Bola #8
Strikers:
9 - Tunde Ojo`);
  assert.deepEqual(
    players.map((p) => [p.name, p.position, p.shirt, p.captain]),
    [
      ["Jonhnson Emmanuel", "GK", null, false],
      ["Ogungbemi Desmond Ayomide", "DF", null, true],
      ["Taiwo Adetunyi", "DF", null, false],
      ["Ade Bola", "MF", 8, false],
      ["Tunde Ojo", "FW", 9, false],
    ],
  );
});

test("numbered list: 1. 2. 3. is numbering, trailing numbers are shirts", () => {
  const { players } = parseSquadPaste(`1. SAMUEL OKON 10 ST
2. david king 1 gk
3. Musa Bello 5 CB captain`);
  assert.deepEqual(
    players.map((p) => [p.name, p.shirt, p.position, p.captain]),
    [
      ["David King", 1, "GK", false],
      ["Musa Bello", 5, "DF", true],
      ["Samuel Okon", 10, "FW", false],
    ],
  );
});

test("CSV rows keep matric numbers out of names", () => {
  const { players } = parseSquadPaste("Ade Bola, EKSU/21/1234, 9, ST\nTunde Ojo\tENG/2021/045\t1\tGK");
  assert.deepEqual(players.map((p) => [p.name, p.matric, p.shirt]), [
    ["Tunde Ojo", "ENG/2021/045", 1],
    ["Ade Bola", "EKSU/21/1234", 9],
  ]);
});

test("emoji bullets and junk lines", () => {
  const { players, skipped } = parseSquadPaste("⚽ Kola Ajayi (7)\n🔥🔥\n• Femi Ade No. 11 winger\n123");
  assert.deepEqual(players.map((p) => [p.name, p.shirt, p.position]), [["Kola Ajayi", 7, null], ["Femi Ade", 11, "FW"]].sort((a, b) => (a[2] ? 0 : 1) - (b[2] ? 0 : 1)));
  assert.ok(skipped.length <= 1);
});

test("issues: missing shirts, clashes, two captains", () => {
  const rows = [
    { name: "A B", shirt: 9, position: null, captain: true, matric: null },
    { name: "C D", shirt: 9, position: null, captain: true, matric: null },
    { name: "E F", shirt: null, position: null, captain: false, matric: null },
  ];
  const issues = squadPasteIssues(rows, [4]);
  assert.equal(issues.length, 3);
  assert.deepEqual(squadPasteIssues([{ name: "X Y", shirt: 4, position: "GK", captain: false, matric: null }], [4]), ["Shirt 4 is used twice (X Y and an existing squad member)."]);
});
