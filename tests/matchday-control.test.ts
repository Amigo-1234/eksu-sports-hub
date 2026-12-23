import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTasks, kickoffBlockers, matchdaySteps, matchesQuery, progress, venueConfirmed, type MatchFacts } from "../src/lib/admin/matchday.ts";

const NOW = Date.parse("2026-12-21T10:00:00Z");
const ID = "ba76670f-0000-4000-8000-000000000001";

function facts(over: Partial<MatchFacts> = {}): MatchFacts {
  return {
    id: ID,
    status: "SCHEDULED",
    scheduledAt: "2026-12-21T12:00:00Z",
    venueName: "EKSU Pitch",
    primary: null,
    backup: null,
    prepDone: false,
    home: { name: "Fountain", lineup: "NONE", provisional: 0 },
    away: { name: "Galacticos", lineup: "NONE", provisional: 0 },
    override: false,
    officials: 0,
    events: 0,
    unnamedGoals: 0,
    report: null,
    featured: false,
    ...over,
  };
}

test("venue TBC / TBA / to be confirmed is not a confirmed venue", () => {
  assert.equal(venueConfirmed("EKSU Pitch"), true);
  for (const v of ["Venue TBC", "tba", "To be confirmed", "", null, undefined]) assert.equal(venueConfirmed(v), false, String(v));
});

test("kick-off blockers mirror what the database enforces: primary operator + both confirmed line-ups", () => {
  assert.deepEqual(kickoffBlockers(facts()), ["Assign a primary operator", "Fountain line-up is missing", "Galacticos line-up is missing"]);
  assert.deepEqual(
    kickoffBlockers(facts({ primary: "Op", home: { name: "Fountain", lineup: "DRAFT", provisional: 0 }, away: { name: "Galacticos", lineup: "CONFIRMED", provisional: 0 } })),
    ["Fountain line-up is a draft: confirm it"],
  );
  // The audited emergency override removes the line-up requirement, never the operator requirement.
  assert.deepEqual(kickoffBlockers(facts({ override: true })), ["Assign a primary operator"]);
  assert.deepEqual(kickoffBlockers(facts({ status: "FT" })), []);
});

test("scheduled match checklist: ordered steps, exact fix links", () => {
  const steps = matchdaySteps(facts(), NOW);
  assert.deepEqual(steps.map((s) => s.key), ["fixture", "operators", "lineups", "officials", "homepage", "kickoff"]);
  const by = Object.fromEntries(steps.map((s) => [s.key, s]));
  assert.equal(by.fixture.state, "done");
  assert.equal(by.operators.state, "todo");
  assert.equal(by.operators.href, `/admin/matchday?m=${ID}#operators`);
  assert.equal(by.lineups.href, `/admin/matches/${ID}/lineup/home`);
  assert.equal(by.kickoff.state, "todo");
  assert.match(by.kickoff.detail, /primary operator/);
  assert.equal(by.officials.state, "na"); // optional
  assert.deepEqual(progress(steps), { done: 1, total: 4 });
});

test("line-up link goes to the side that still needs work", () => {
  const f = facts({ home: { name: "Fountain", lineup: "CONFIRMED", provisional: 0 }, away: { name: "Galacticos", lineup: "DRAFT", provisional: 0 } });
  assert.equal(matchdaySteps(f, NOW).find((s) => s.key === "lineups")!.href, `/admin/matches/${ID}/lineup/away`);
});

test("ready match: every required step done", () => {
  const f = facts({
    primary: "Op",
    home: { name: "Fountain", lineup: "CONFIRMED", provisional: 0 },
    away: { name: "Galacticos", lineup: "CONFIRMED", provisional: 0 },
  });
  const steps = matchdaySteps(f, NOW);
  const p = progress(steps);
  assert.equal(p.done, p.total);
  assert.equal(steps.find((s) => s.key === "kickoff")!.state, "done");
});

test("finished match: verify scorers and provisional players, then the report", () => {
  const f = facts({
    status: "FT",
    primary: "Op",
    home: { name: "Fountain", lineup: "CONFIRMED", provisional: 2 },
    away: { name: "Galacticos", lineup: "CONFIRMED", provisional: 0 },
    events: 5,
    unnamedGoals: 1,
  });
  const steps = matchdaySteps(f, NOW);
  assert.deepEqual(steps.map((s) => s.key), ["fixture", "operators", "lineups", "officials", "verify", "report"]);
  const verify = steps.find((s) => s.key === "verify")!;
  assert.equal(verify.state, "warn");
  assert.match(verify.detail, /1 goal without a scorer/);
  assert.match(verify.detail, /2 provisional players/);
  assert.equal(verify.href, `/admin/matches/${ID}#events`);
  assert.equal(steps.find((s) => s.key === "report")!.state, "todo");
  const withReport = matchdaySteps({ ...f, unnamedGoals: 0, home: { ...f.home, provisional: 0 }, report: { href: "/news/x", published: true } }, NOW);
  assert.equal(withReport.find((s) => s.key === "report")!.state, "done");
  assert.equal(withReport.find((s) => s.key === "verify")!.state, "done");
});

test("live match shows the live monitor step and defers verification", () => {
  const steps = matchdaySteps(facts({ status: "2H", primary: "Op" }), NOW);
  assert.ok(steps.some((s) => s.key === "live" && s.href === "/admin/live"));
  assert.equal(steps.find((s) => s.key === "verify")!.state, "na");
  assert.ok(!steps.some((s) => s.key === "kickoff"));
});

test("past scheduled match with no events asks for the result", () => {
  const late = matchdaySteps(facts({ scheduledAt: "2026-12-20T12:00:00Z" }), NOW);
  const r = late.find((s) => s.key === "result")!;
  assert.equal(r.state, "todo");
  assert.equal(r.href, `/admin/matches/${ID}#result`);
  assert.ok(!matchdaySteps(facts(), NOW).some((s) => s.key === "result")); // kick-off still ahead
});

test("postponed / cancelled matches only offer fixture details", () => {
  assert.deepEqual(matchdaySteps(facts({ status: "POSTPONED" }), NOW).map((s) => s.key), ["fixture", "officials"]);
});

test("dashboard tasks: grouped, urgent first, each item links to the exact fix", () => {
  const upcoming = [
    { id: "a", label: "FOU v GAL", competition: "ENS", scheduledAt: "2026-12-21T11:00:00Z", primary: false, homeLineup: true, awayLineup: false, homeName: "FOU", awayName: "GAL", venueName: "EKSU Pitch" },
    { id: "b", label: "BEL v IGE", competition: "ENS", scheduledAt: "2026-12-24T12:00:00Z", primary: true, homeLineup: true, awayLineup: true, homeName: "BEL", awayName: "IGE", venueName: "Venue TBC" },
  ];
  const groups = buildTasks({
    now: NOW,
    upcoming,
    stale: [{ id: "s1", label: "DSA v DSL" }],
    unnamed: [{ match_id: "u1", label: "EKS v FOU", n: 2 }],
    finishedWithoutReport: [{ id: "f1", label: "EKS 2–1 FOU", scheduledAt: "2026-12-19T12:00:00Z" }],
    newsDrafts: [{ id: "n1", title: "", updatedAt: "2026-12-20T12:00:00Z" }],
    formatTime: () => "T",
  });
  assert.deepEqual(groups.map((g) => g.key), ["no-result", "soon", "operator", "lineup", "venue", "verify", "report", "news"]);
  const by = Object.fromEntries(groups.map((g) => [g.key, g]));
  assert.equal(by["no-result"].severity, "high");
  assert.equal(by["no-result"].items[0].href, "/admin/matches/s1#result");
  assert.equal(by.soon.items.length, 1);
  assert.equal(by.soon.items[0].detail, "no operator · GAL line-up");
  assert.equal(by.operator.items[0].href, "/admin/matchday?m=a#operators");
  assert.deepEqual(by.lineup.items.map((i) => i.href), ["/admin/matches/a/lineup/away"]);
  assert.equal(by.venue.items[0].href, "/admin/matches/b#fixture");
  assert.equal(by.verify.items[0].href, "/admin/matches/u1#events");
  assert.equal(by.report.items[0].href, "/admin/matchday?m=f1#report");
  assert.equal(by.news.items[0].title, "Untitled draft");
  assert.equal(by.news.items[0].href, "/admin/news/n1");
});

test("dashboard tasks: nothing to do → no groups", () => {
  assert.deepEqual(buildTasks({ now: NOW, upcoming: [], stale: [], unnamed: [], finishedWithoutReport: [], newsDrafts: [], formatTime: () => "" }), []);
});

test("match search matches every word, any order, case-insensitive", () => {
  assert.equal(matchesQuery("gal fount", "Fountain FC EKSU Galacticos FA ENS Unity Cup"), true);
  assert.equal(matchesQuery("ENS darul", "Fountain FC EKSU Galacticos FA ENS Unity Cup"), false);
  assert.equal(matchesQuery("", "anything"), true);
});
