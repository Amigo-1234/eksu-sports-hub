import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { actionLabel, actionWords, recordHref, summariseActivity, thingLabel, type ActivityRow } from "../src/lib/admin/audit-words.ts";
import { fixtureView } from "../src/lib/admin/fixture-views.ts";
import { fixtureSides, searchTerm } from "../src/lib/admin/search.ts";
import { activeHref, CREATE, crumbs, FAN_TABS, findPages, FIXTURE_TABS, MEDIA_TABS, NAV, PLAYER_TABS, REGISTRATION_TABS } from "../src/components/admin/nav.ts";

const ID = "c930c3bd-fc64-46d3-9bf6-51b95148bfd0";
const DASH = join(import.meta.dirname, "../src/app/admin/(dash)");
const pages = (dir: string, at = "/admin"): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name), `${at}/${e.name}`) : e.name === "page.tsx" ? [at] : []));
const hrefs = [...NAV.flatMap((g) => g.items), ...CREATE, ...FIXTURE_TABS, ...PLAYER_TABS, ...MEDIA_TABS, ...REGISTRATION_TABS, ...FAN_TABS].map((i) => i.href);

test("every menu, tab and create link opens a page that exists", () => {
  for (const href of hrefs) assert.ok(existsSync(join(DASH, href.replace(/^\/admin\/?/, ""), "page.tsx")), href);
});

test("every admin page belongs to a menu item, and every fixed page can be reached from the menu, a tab or Create", () => {
  const linked = new Set(hrefs);
  for (const p of pages(DASH)) {
    assert.ok(activeHref(p), `${p} highlights nothing in the menu`);
    // The way to register someone by hand is a button on Registrations.
    if (!p.includes("[") && p !== "/admin/registrations/new") assert.ok(linked.has(p), `${p} is not linked`);
  }
});

test("the menu highlights the closest page", () => {
  assert.equal(activeHref("/admin"), "/admin");
  assert.equal(activeHref(`/admin/matches/${ID}`), "/admin/matches");
  assert.equal(activeHref("/admin/matches/attention"), "/admin/matches/attention");
  assert.equal(activeHref("/admin/screening"), "/admin/players");
  assert.equal(activeHref("/admin/matchday"), "/admin/matchday");
  assert.equal(activeHref("/operator"), null);
});

test("breadcrumbs never show a raw record id and never link the current page", () => {
  assert.deepEqual(crumbs(`/admin/matches/${ID}/lineup/home`).map((c) => c.label), ["Match operations", "Fixtures", "Match", "Line-up"]);
  assert.deepEqual(crumbs("/admin/screening").map((c) => c.label), ["Teams & players", "Players", "Past screening"]);
  for (const p of ["/admin", `/admin/players/${ID}`, "/admin/registrations/windows"]) {
    const c = crumbs(p);
    assert.equal(c.at(-1)!.href, undefined);
    assert.ok(c.every((x) => !x.label.includes(ID)));
  }
});

test("the search box finds pages by name and by other words", () => {
  assert.equal(findPages("standings")[0].href, "/admin/standings");
  assert.ok(findPages("new fixture").some((p) => p.href === "/admin/matches/new"));
  assert.ok(findPages("league table").some((p) => p.href === "/admin/standings"));
  assert.ok(findPages("missing sco").some((p) => p.href === "/admin/matches/scorers"));
  assert.deepEqual(findPages("zzzz"), []);
});

test("fixture list links from before the redesign open the right view", () => {
  assert.equal(fixtureView({}), "upcoming");
  assert.equal(fixtureView({ view: "results" }), "results");
  assert.equal(fixtureView({ view: "constructor" }), "upcoming");
  assert.equal(fixtureView({ when: "today" }), "today");
  assert.equal(fixtureView({ status: "ft" }), "results");
  assert.equal(fixtureView({ status: "cancelled" }), "all");
  assert.equal(fixtureView({ operator: "no-primary" }), "upcoming");
  assert.equal(fixtureView({ competition: ID }), "all");
});

test("search text cannot carry filter syntax", () => {
  assert.equal(searchTerm("  a%_*,().b\\:c  "), "a .b c");
  assert.equal(searchTerm("x".repeat(200)).length, 60);
  assert.equal(searchTerm(null), "");
  assert.deepEqual(fixtureSides("Law v Science"), ["Law", "Science"]);
  assert.deepEqual(fixtureSides("Oba's FA vs. Galacticos"), ["Oba's FA", "Galacticos"]);
  assert.deepEqual(fixtureSides("Law"), ["Law"]);
});

test("audit records read as sentences, and unknown codes still read", () => {
  assert.equal(actionWords("ADMIN_UPDATE", "news_posts"), "Changed a news story");
  assert.equal(actionWords("MATCH_POSTPONED", "match"), "Postponed a match");
  assert.equal(actionWords("SOMETHING_NEW", "match"), "Something new");
  assert.equal(actionLabel("ADMIN_DELETE"), "Deleted a record");
  assert.equal(thingLabel("announcement_cards"), "Announcement card");
  assert.equal(recordHref("player", ID, null), `/admin/players/${ID}`);
  assert.equal(recordHref("fan_comments", ID, null), null);
});

test("the same repeated work becomes one line; a deleted record has no link", () => {
  const row = (n: number, over: Partial<ActivityRow> = {}): ActivityRow => ({ id: String(n), at: "2026-12-30T10:00:00Z", action: "SQUAD_PLAYER_ADDED", entity: "squad_player", entityId: ID, matchId: null, match: null, actor: "A", ...over });
  const out = summariseActivity([row(1), row(2), row(3), row(4, { actor: "B" }), row(5, { action: "ADMIN_DELETE", entity: "teams" })], 8);
  assert.deepEqual(out.map((a) => a.times), [3, 1, 1]);
  assert.equal(out[2].href, null);
  assert.equal(summariseActivity([row(1), row(2, { actor: "B" }), row(3)], 2).length, 2);
});

test("the search and alerts addresses check the ADMIN role before reading anything", () => {
  for (const name of ["search", "alerts"]) {
    const code = readFileSync(join(import.meta.dirname, `../src/app/admin/api/${name}/route.ts`), "utf8");
    const guard = code.indexOf("await assertAdmin()");
    assert.ok(guard > 0 && code.includes("status: 403") && code.includes("no-store"), name);
    assert.ok(guard < code.indexOf("return NextResponse.json({ g") || name === "alerts", name);
  }
});
