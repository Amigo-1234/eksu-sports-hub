/** News CMS: match drafts from records, photo list validation. Run: npm run test:newscms */
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchDraft, type TemplateMatch } from "../src/lib/news/templates.ts";
import { parseNewsImages } from "../src/lib/news/media.ts";

const base: TemplateMatch = {
  home: "DM Greeners", away: "Downfall FC", competition: "Sports Directorate Friendlies — 29 Nov 2026", round: "Friendly",
  kickoffAt: "2026-11-29T06:00:00Z", venue: null, status: "FULL_TIME", score: { home: 2, away: 6 }, halfTime: { home: 0, away: 1 },
  events: [
    { type: "GOAL", side: "away", minute: 12, player: "Vini Jr" },
    { type: "PENALTY_GOAL", side: "away", minute: 48, player: "Abdol" },
    { type: "OWN_GOAL", side: "away", minute: 54, player: "Ankara" },
    { type: "GOAL", side: "home", minute: 80, player: null },
    { type: "RED_CARD", side: "home", minute: 70, player: "Tunde" },
    { type: "YELLOW_CARD", side: "away", minute: 30, player: "Zico" },
  ],
};

test("report: result, half-time, scorers (pens, own goals, unknown), cards — nothing invented", () => {
  const d = matchDraft("report", base);
  assert.equal(d.title, "DM Greeners 2–6 Downfall FC: full-time");
  assert.match(d.body, /Downfall FC beat DM Greeners 6–2 in Sports Directorate Friendlies — 29 Nov 2026 \(Friendly\) on Sunday,? 29 November 2026\./);
  assert.match(d.body, /It was 0–1 at half-time\./);
  assert.match(d.body, /Goals for Downfall FC: Vini Jr 12' and Abdol 48' \(pen\)\./);
  assert.match(d.body, /Goals for DM Greeners: an own goal by Ankara 54' and an unidentified player 80'\./);
  assert.match(d.body, /Sent off: Tunde \(DM Greeners, 70'\)\./);
  assert.match(d.body, /1 yellow card\./);
  assert.doesNotMatch(d.body, /said|quote|"|brilliant|dominant/i, "no quotes or opinions");
});

test("draw and preview wording", () => {
  assert.match(matchDraft("report", { ...base, score: { home: 1, away: 1 }, events: [] }).summary, /drew 1–1/);
  const p = matchDraft("preview", { ...base, status: "SCHEDULED", score: null, venue: "EKSU Sports Complex", homeForm: ["W", "D", "L"], awayForm: [], meetings: [] });
  assert.equal(p.title, "Preview: DM Greeners v Downfall FC");
  assert.match(p.body, /kick-off 07:00 WAT at EKSU Sports Complex/);
  assert.match(p.body, /1 win, 1 draw and 1 defeat in their last 3 recorded matches \(W D L\)/);
  assert.match(p.body, /no earlier meeting/);
});

test("photo list: valid paths and alt text required", () => {
  const ok = parseNewsImages(JSON.stringify([{ path: "posts/derby/AbCdEfGh12345678.jpg", alt: "Players celebrate", width: 1600, height: 900, caption: "Full-time" }]));
  assert.equal(ok?.length, 1);
  assert.equal(parseNewsImages(JSON.stringify([{ path: "posts/derby/AbCdEfGh12345678.jpg", alt: " ", width: 10, height: 10 }])), null, "alt text required");
  assert.equal(parseNewsImages(JSON.stringify([{ path: "../secret.jpg", alt: "x", width: 10, height: 10 }])), null, "path must stay in posts/");
  assert.deepEqual(parseNewsImages(""), []);
});
