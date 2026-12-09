import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalPath, decide, isMissingFunction, lookupPlayer, profileSlug, type LookupResult } from "../src/lib/player-gate.ts";

const PETER = { player_id: "9bd840d3-358d-4460-b4c6-1485f1a6fea3", player_name: "Peter Abiodun", prefix_shared: false };
const found = (rows = [PETER]): LookupResult => ({ ok: true, rows });

test("only profile paths are gated", () => {
  assert.equal(profileSlug("/players"), null);
  assert.equal(profileSlug("/players/"), null);
  assert.equal(profileSlug("/players/peter-abiodun-9bd840d3"), "peter-abiodun-9bd840d3");
  assert.equal(profileSlug("/players/a/b"), null);
  assert.deepEqual(decide("/teams/x", null), { kind: "pass" });
});

test("valid profile passes (page renders with 200)", () => {
  assert.deepEqual(decide("/players/peter-abiodun-9bd840d3", found()), { kind: "pass" });
});

test("unknown, hidden, opted-out or placeholder players get a real 404", () => {
  // The lookup only returns public players, so all of these come back empty.
  assert.deepEqual(decide("/players/nobody-deadbeef", found([])), { kind: "not-found" });
  // No id part at all: 404 without asking the database.
  assert.deepEqual(decide("/players/peter-abiodun", null), { kind: "not-found" });
  // A short key shared by two public players is ambiguous.
  assert.deepEqual(decide("/players/x-9bd840d3", found([PETER, { ...PETER, player_id: "9bd840d3-0000-4000-8000-000000000000" }])), { kind: "not-found" });
});

test("old or misspelt names redirect to the one canonical address", () => {
  assert.deepEqual(decide("/players/PETER-9bd840d3", found()), { kind: "redirect", to: "/players/peter-abiodun-9bd840d3" });
  assert.deepEqual(decide(`/players/peter-abiodun-${PETER.player_id}`, found()), { kind: "redirect", to: "/players/peter-abiodun-9bd840d3" });
  assert.deepEqual(decide("/players/peter-abiodun-9bd840d3/", found()), { kind: "pass" });
  assert.equal(canonicalPath({ ...PETER, prefix_shared: true }), `/players/peter-abiodun-${PETER.player_id}`);
});

test("database outage is a retryable 503, never a false 404", () => {
  assert.deepEqual(decide("/players/peter-abiodun-9bd840d3", { ok: false, reason: "unavailable" }), { kind: "unavailable" });
  // Database without the lookup function yet: fall back to the page (old behaviour).
  assert.deepEqual(decide("/players/peter-abiodun-9bd840d3", { ok: false, reason: "missing-function" }), { kind: "pass" });
});

const fakeFetch = (status: number, body: unknown, fail = false): typeof fetch =>
  (async () => {
    if (fail) throw new TypeError("fetch failed");
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
const env = { url: "https://db.example", key: "public-key" };

test("lookup separates found, missing, outage and unmigrated database", async () => {
  assert.deepEqual(await lookupPlayer("9bd840d3", env, fakeFetch(200, [PETER])), { ok: true, rows: [PETER] });
  assert.deepEqual(await lookupPlayer("deadbeef", env, fakeFetch(200, [])), { ok: true, rows: [] });
  assert.deepEqual(await lookupPlayer("9bd840d3", env, fakeFetch(503, { message: "down" })), { ok: false, reason: "unavailable" });
  assert.deepEqual(await lookupPlayer("9bd840d3", env, fakeFetch(500, { code: "XX000" })), { ok: false, reason: "unavailable" });
  assert.deepEqual(await lookupPlayer("9bd840d3", env, fakeFetch(0, null, true)), { ok: false, reason: "unavailable" });
  assert.deepEqual(await lookupPlayer("9bd840d3", env, fakeFetch(404, { code: "PGRST202" })), { ok: false, reason: "missing-function" });
  assert.deepEqual(await lookupPlayer("9bd840d3", env, fakeFetch(200, { not: "an array" })), { ok: false, reason: "unavailable" });
});

test("only a missing function counts as 'not migrated'; other errors are failures", () => {
  assert.equal(isMissingFunction({ code: "PGRST202" }), true);
  assert.equal(isMissingFunction({ code: "42883" }), true);
  assert.equal(isMissingFunction({ code: "57014" }), false); // statement timeout
  assert.equal(isMissingFunction({ code: "PGRST301" }), false);
  assert.equal(isMissingFunction(null), false);
});
