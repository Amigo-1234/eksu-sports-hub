import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDirectory, findByIdKey, idKeyFromSlug, idKeys, linkMentions, mentionedPlayers, playerHref, playerSlug, slugifyName, type PublicPlayer } from "../src/lib/players.ts";

const p = (id: string, name: string, teamId = "t1", extra: Partial<PublicPlayer> = {}): PublicPlayer => ({
  id, name, teamId, shirtNumber: 1, position: "FW", captain: false, lastActivityAt: null, ...extra,
});
const A = "3f9a2c1d-0000-4000-8000-000000000001";
const B = "77aa0011-0000-4000-8000-000000000002";
const C = "3f9a2c1d-1111-4000-8000-000000000003"; // shares A's first 8 characters

test("readable slugs", () => {
  assert.equal(slugifyName("Peter  Abiodun"), "peter-abiodun");
  assert.equal(slugifyName("Samuel (CF)"), "samuel-cf");
  assert.equal(slugifyName("Émeka O'Neil"), "emeka-o-neil");
  assert.equal(playerSlug("Peter Abiodun", "3f9a2c1d"), "peter-abiodun-3f9a2c1d");
  assert.equal(playerSlug("!!!", "3f9a2c1d"), "player-3f9a2c1d");
});

test("id part: 8 characters, full id when the prefix is shared", () => {
  const k = idKeys([A, B, C]);
  assert.equal(k.get(B), "77aa0011");
  assert.equal(k.get(A), A);
  assert.equal(k.get(C), C);
  assert.equal(idKeyFromSlug("peter-abiodun-3f9a2c1d"), "3f9a2c1d");
  assert.equal(idKeyFromSlug(`peter-abiodun-${A}`), A);
  assert.equal(idKeyFromSlug("peter-abiodun"), null);
});

test("same names stay apart; renamed players keep their id", () => {
  const dir = buildDirectory([p(A, "John Ade"), p(B, "John Ade", "t2")]);
  assert.notEqual(dir.byId.get(A)!.path, dir.byId.get(B)!.path);
  assert.equal(findByIdKey(dir, "77aa0011")?.player.id, B);
  assert.equal(findByIdKey(dir, "deadbeef"), null);
});

test("name links only when unique within the team", () => {
  const dir = buildDirectory([p(A, "John Ade"), p(B, "john  ade"), p(C, "Kante", "t2")]);
  assert.equal(playerHref(dir, "t1", "John Ade"), undefined);
  assert.equal(playerHref(dir, "t2", "kante"), dir.byId.get(C)!.path);
  assert.equal(playerHref(dir, "t3", "Kante"), undefined);
});

test("a player in two squads has one profile", () => {
  const dir = buildDirectory([p(A, "John Ade", "t1"), p(A, "John Ade", "t2")]);
  assert.equal(dir.byId.size, 1);
  assert.equal(dir.byId.get(A)!.teams.length, 2);
});

test("news mentions: full, unique names only; first mention linked", () => {
  const dir = buildDirectory([p(A, "Emmanuel Olorunfemi"), p(B, "Kante"), p(C, "John Ade"), p("99999999-0000-4000-8000-000000000009", "John Ade", "t2")]);
  const m = mentionedPlayers(dir, "Emmanuel Olorunfemi scored; Kante and John Ade also played. Emmanuel Olorunfemi again.");
  assert.deepEqual(m.map((x) => x.name), ["Emmanuel Olorunfemi"]);
  const used = new Set<string>();
  const parts = linkMentions("Goal by Emmanuel Olorunfemi (pen).", m, used);
  assert.equal(parts.length, 3);
  assert.deepEqual(parts[1], { text: "Emmanuel Olorunfemi", href: dir.byId.get(A)!.path });
  assert.deepEqual(linkMentions("Emmanuel Olorunfemi again.", m, used), ["Emmanuel Olorunfemi again."]);
  assert.deepEqual(linkMentions("Emmanuel Olorunfemis", m, new Set()), ["Emmanuel Olorunfemis"]);
});
