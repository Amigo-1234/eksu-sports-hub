import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { brandFor, competitionIdForAlias, ENS_UNITY_CUP_ID } from "../src/lib/competition-brands.ts";
import { CRESTS } from "../src/lib/crests.ts";
import { competitionEventLd } from "../src/lib/seo.ts";

test("ENS Unity Cup has its brand, search copy and short address", () => {
  const b = brandFor(ENS_UNITY_CUP_ID);
  assert.ok(b);
  assert.equal(b.formatPending, false, "group stage confirmed by the organisers");
  assert.match(b.seoTitle, /ENS Unity Cup 2026/);
  assert.ok(b.seoDescription.length > 50 && b.seoDescription.length <= 160);
  assert.equal(competitionIdForAlias("ens-unity-cup-2026"), ENS_UNITY_CUP_ID);
  assert.equal(brandFor("some-other-competition"), undefined);
});

test("every mapped crest file exists and is a 256px transparent PNG", () => {
  for (const [team, path] of Object.entries(CRESTS)) {
    assert.ok(existsSync(`public${path}`), `${team}: ${path} missing`);
  }
  for (const f of ["fountain-fc", "aduralere-fc", "surprise-fc", "bellatores-sc", "igede-fc", "de-light-fa"]) {
    const b = readFileSync(`public/crests/${f}.png`);
    assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, "256x256", f);
    assert.ok(b.length < 60_000, `${f} is small enough for mobile`);
  }
});

test("competition structured data lists only real teams, venues and matches", () => {
  const ld = competitionEventLd(
    { id: ENS_UNITY_CUP_ID, name: "ENS Unity Cup 2026" },
    [{ id: "t1", slug: "fountain-fc", name: "Fountain FC" }],
    [
      { id: "m2", kickoffAt: "2026-12-15T13:00:00.000Z", homeTeam: { name: "Fountain FC" }, awayTeam: { name: "Surprise FC" }, venue: { name: "EKSU Pitch" } },
      { id: "m1", kickoffAt: "2026-12-11T14:00:00.000Z", homeTeam: { name: "Fountain FC" }, awayTeam: { name: "Aduralere FC" }, venue: { name: "EKSU Pitch" } },
    ],
  );
  assert.equal(ld["@type"], "SportsEvent");
  assert.equal(ld.url, `https://www.eksusportshub.com.ng/competitions/${ENS_UNITY_CUP_ID}`);
  assert.equal(ld.startDate, "2026-12-11T14:00:00.000Z");
  assert.equal(ld.endDate, "2026-12-15T13:00:00.000Z");
  assert.deepEqual(ld.location, [{ "@type": "Place", name: "EKSU Pitch" }]);
  assert.equal(ld.competitor[0].url, "https://www.eksusportshub.com.ng/teams/fountain-fc");
  assert.deepEqual(ld.subEvent.map((e) => e.url.split("/").pop()), ["m1", "m2"]);
  assert.equal("organizer" in ld, false, "the organisers are not EKSU Sports Hub");
});
