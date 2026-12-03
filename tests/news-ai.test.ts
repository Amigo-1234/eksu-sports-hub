/** AI Newsroom: prompts, request validation and checks on model output. Run: npm run test:newsai */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clip,
  DRAFT_SCHEMA,
  factsBlock,
  generatePrompt,
  mockDraft,
  parseAiRequest,
  parseDraft,
  parseTransform,
  plainBody,
  slugify,
  SYSTEM_INSTRUCTION,
  transformPrompt,
  type AiCandidates,
  type AiFacts,
} from "../src/lib/news/ai/core.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const facts: AiFacts = {
  today: "Wednesday 3 December 2026",
  match: {
    home: "EKSU Galacticos", away: "Engineering FC", competition: "VC Cup", round: "Group A", date: "Friday 5 December 2026", kickoff: "16:00",
    venue: null, status: "Full time", score: { home: 2, away: 1 }, halfTime: { home: 1, away: 0 }, events: ["12' goal — Tunde (EKSU Galacticos)"],
  },
  teams: ["EKSU Galacticos"],
  players: ["Tunde"],
};
const cand: AiCandidates = { teams: [{ key: "T1", id: ID, name: "EKSU Galacticos" }], competitions: [{ key: "C1", id: ID2, name: "VC Cup" }], matches: [] };

test("facts block carries only the record, and says when the venue is unknown", () => {
  const f = factsBlock(facts);
  assert.match(f, /Final score: EKSU Galacticos 2–1 Engineering FC/);
  assert.match(f, /Venue: not confirmed/);
  assert.match(f, /do not match them to faces/);
  assert.doesNotMatch(f, /matric/i);
});

test("system rules forbid invented facts, face identification and made-up quotes", () => {
  assert.match(SYSTEM_INSTRUCTION, /Never identify a person from how they look/);
  assert.match(SYSTEM_INSTRUCTION, /Never write a quote yourself/);
  assert.match(SYSTEM_INSTRUCTION, /needs_info/);
  const p = generatePrompt({ type: "REPORT", length: "short", notes: "Rainy day", photoCount: 2 }, facts, cand);
  assert.match(p, /Return exactly 2 photo entries/);
  assert.match(p, /T1: EKSU Galacticos/);
  assert.ok(DRAFT_SCHEMA.required.includes("needs_info"));
});

test("transform prompt works on one section and keeps the editor's facts", () => {
  const p = transformPrompt({ field: "title", op: "improve", notes: "", current: { title: "Old", summary: "S", body: "B" } }, facts);
  assert.match(p, /Work only on the headline/);
  assert.match(p, /Headline: Old/);
});

test("request validation", () => {
  assert.equal(typeof parseAiRequest({ action: "generate", type: "NOPE", length: "short" }), "string");
  assert.equal(typeof parseAiRequest({ action: "generate", type: "GENERAL", length: "short" }), "string", "needs photo, notes or match");
  assert.equal(typeof parseAiRequest({ action: "generate", type: "GENERAL", length: "short", photos: ["registration/x/abcdefgh.jpg"] }), "string", "only story photos");
  const ok = parseAiRequest({
    action: "generate", type: "TRAINING", length: "standard", notes: " warm-up ",
    photos: ["posts/draft/AbCdEfGh12345678.jpg", "posts/draft/AbCdEfGh12345679.jpg", "posts/draft/AbCdEfGh1234567A.jpg", "posts/draft/AbCdEfGh1234567B.jpg", "posts/draft/AbCdEfGh1234567C.jpg"],
    teamIds: [ID, ID, "x"], matchId: "not-a-uuid",
  });
  assert.ok(typeof ok === "object" && ok.action === "generate");
  assert.equal(ok.photos.length, 4, "at most 4 photos go to the AI");
  assert.deepEqual(ok.teamIds, [ID]);
  assert.equal(ok.matchId, null);
  assert.equal(ok.notes, "warm-up");
  assert.equal(typeof parseAiRequest({ action: "transform", field: "body", op: "shorten", current: { body: "" }, notes: "x" }), "string", "nothing to shorten");
  assert.equal(typeof parseAiRequest({ action: "generate", type: "GENERAL", length: "short", notes: "x".repeat(2001) }), "string");
});

test("draft output is cleaned: plain text, limits, unknown keys dropped", () => {
  const d = parseDraft(
    JSON.stringify({
      needs_info: false, questions: [], headline: "Galacticos beat Engineering 2–1.", summary: "  A win.  ",
      body: "## Heading\n\n**Galacticos** won.\n\n- Tunde scored", category: "NOT_A_CATEGORY",
      seo_title: "x".repeat(90), meta_description: "", slug: "Galacticos Beat Engineering!!", photos: [{ alt: "Players warm up", caption: "Warm-up" }],
      facts_used: ["Final score 2–1"], to_confirm: [], suggested_team_keys: ["T1", "T9"], suggested_competition_key: "C1", suggested_match_key: "M7",
    }),
    2,
    cand,
  );
  assert.equal(d.headline, "Galacticos beat Engineering 2–1");
  assert.equal(d.body, "Heading\n\nGalacticos won.\n\nTunde scored");
  assert.equal(d.category, "UPDATE");
  assert.ok(d.seoTitle.length <= 70);
  assert.equal(d.metaDescription, "A win.");
  assert.equal(d.slug, "galacticos-beat-engineering");
  assert.equal(d.photos.length, 2);
  assert.deepEqual(d.photos[1], { alt: "", caption: "" });
  assert.deepEqual(d.suggested, { teamIds: [ID], competitionId: ID2, matchId: null });
});

test("a draft with no body counts as needing information", () => {
  const d = parseDraft(JSON.stringify({ needs_info: false, headline: "", body: "" }), 0, cand);
  assert.equal(d.needsInfo, true);
  assert.ok(d.questions.length > 0);
  assert.throws(() => parseDraft("not json", 0, cand), /BAD_OUTPUT/);
  assert.throws(() => parseTransform(JSON.stringify({ text: "" }), "title"), /BAD_OUTPUT/);
  assert.equal(parseTransform(JSON.stringify({ text: "New headline." }), "title"), "New headline");
});

test("helpers", () => {
  assert.equal(slugify("Ọ̀rẹ́ FC v Lions — 2026"), "ore-fc-v-lions-2026");
  assert.equal(clip("one two three four", 9), "one two");
  assert.equal(plainBody("a\r\n\r\n\r\nb"), "a\n\nb");
});

test("mock drafts are clearly labelled and never invent a score", () => {
  const m = mockDraft({ type: "GENERAL", length: "short", notes: "", photoCount: 1 }, facts);
  assert.match(m.headline, /^\[MOCK\]/);
  assert.match(m.body, /^MOCK DRAFT/);
  const noScore = mockDraft({ type: "REPORT", length: "short", notes: "", photoCount: 0 }, { today: "x", teams: [], players: [] });
  assert.equal(noScore.needsInfo, true);
  assert.equal(noScore.body, "");
});
