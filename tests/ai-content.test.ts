/** AI Content Studio: ready-made texts, privacy placeholders and fact checks. Run: npm run test:aicontent */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  announcePrompt, captionPrompt, channelsFor, checkWriting, createMask, factLines, missingFacts, parseAnnouncement, parseCaptions, parseContentRequest,
  parseSpotlight, readyMade, matchAnnouncement, PLACEHOLDER_RULE, scorerLines, sensitiveTopic, showJson, wrongWinner, spotlightDraft, spotlightMissing, tidy, type ContentFacts, type MatchFacts, type SpotlightFacts,
} from "../src/lib/ai/content.ts";
import { blockedReason, draftWarnings, hideRequest } from "../src/lib/news/ai/privacy.ts";
import { factsBlock, generatePrompt, parseAiRequest, transformPrompt } from "../src/lib/news/ai/core.ts";

const goal = (team: string, player: string | null, minute: string, x = {}) => ({ team, player, minute, own: false, penalty: false, ...x });
const ft: MatchFacts = {
  home: "Roms", away: "Galacticos", competition: "NLO Cup", round: "Matchday 2", date: "Saturday 19 December 2026", kickoff: "16:00", venue: null, status: "FULL_TIME",
  score: { home: 0, away: 3 }, goals: [goal("Galacticos", "Samad Bello", "12'"), goal("Galacticos", "Samad Bello", "40'"), goal("Galacticos", "Tunde Ojo", "70'", { penalty: true })],
};
const next: MatchFacts = { ...ft, status: "SCHEDULED", score: null, goals: [], venue: "EKSU Football Pitch" };
const about = (match: MatchFacts, x: Partial<ContentFacts> = {}): ContentFacts => ({ source: "match", title: "", text: "", video: false, match, teams: [], players: [], url: "https://www.eksusportshub.com.ng/matches/1", personal: false, ...x });
const plain = createMask([]);
const answer = (text: string, video = false) => JSON.stringify(Object.fromEntries(channelsFor(video).map((c) => [c, text])));

test("a result caption gives the right winner, score and scorers without AI", () => {
  const c = readyMade(about(ft));
  assert.match(c.short!, /^Galacticos beat Roms 3–0 in the NLO Cup \(Matchday 2\)\.$/);
  assert.match(c.whatsapp!, /Full time: Roms 0–3 Galacticos/);
  assert.match(c.whatsapp!, /Galacticos: Samad Bello 12', 40'; Tunde Ojo 70' \(pen\)/);
  assert.match(c.whatsapp!, /Match page: https:\/\/www\.eksusportshub\.com\.ng\/matches\/1$/);
  assert.ok(c.x!.length <= 280 && c.x!.endsWith("/matches/1"));
  assert.equal(c.youtube, undefined);
  assert.match(readyMade(about({ ...ft, score: { home: 1, away: 1 }, goals: [] })).short!, /drew 1–1/);
});

test("fixtures use campus time; what is missing is said, never filled in", () => {
  assert.match(readyMade(about(next)).short!, /Saturday 19 December 2026 at 4:00 PM, EKSU Football Pitch/);
  assert.ok(missingFacts(about({ ...next, venue: null })).includes("Venue not confirmed."));
  assert.doesNotMatch(Object.values(readyMade(about({ ...next, venue: null }))).join(), /confirmed|TBC|Venue/);
  assert.ok(missingFacts(about(next, { url: null })).some((x) => /no link/.test(x)));
  assert.match(readyMade(about({ ...next, status: "POSTPONED" })).short!, /has been postponed/);
  const late = about({ ...next, status: "NO_RESULT" });
  assert.doesNotMatch(Object.values(readyMade(late)).join(), /next up|face|beat|played/i);
  assert.match(missingFacts(late).join(), /result is not recorded/);
  // A match in play never shows its passing score.
  const live = Object.values(readyMade(about({ ...ft, status: "LIVE" }))).join();
  assert.doesNotMatch(live, /3|beat/);
});

test("competition names read well", () => {
  const named = (competition: string, round: string) => readyMade(about({ ...ft, competition, round })).short!;
  assert.match(named("NLO Cup 2026/27 (EKSU Galacticos FA)", "NLO Cup"), /in the NLO Cup 2026\/27\.$/);
  assert.match(named("ENS Unity Cup 2026 — Irepodun/Ifelodun, Ekiti State", "Semi-final"), /in the ENS Unity Cup 2026 \(Semi-final\)\.$/);
});

test("scorers are left out unless every goal is recorded with a name", () => {
  assert.deepEqual(scorerLines({ ...ft, goals: ft.goals.slice(1) }), []);
  assert.deepEqual(scorerLines({ ...ft, goals: [...ft.goals.slice(1), goal("Galacticos", null, "80'")] }), []);
  assert.deepEqual(scorerLines({ ...ft, goals: ft.goals.map((g) => ({ ...g, minute: "90'" })) }), ["Galacticos: Samad Bello (2); Tunde Ojo"]);
  assert.match(missingFacts(about({ ...ft, goals: [] })).join(), /scorers are left out/);
});

test("names, phones, emails and matric numbers never reach the prompt, and come back intact", () => {
  const mask = createMask(["Samad Bello", "Tunde Ojo"], ["Ade Kola", "Musa"]);
  const f = about(ft, { source: "news", title: "Samad shines", text: "SAMAD BELLO's double. Ade  Kola watched. Call 0705 151 6542 or a.b@mail.com, CSC/2021/045.", players: ["Samad Bello"] });
  const sent = mask.hide(captionPrompt(f, "professional", "Bello was calm"));
  assert.doesNotMatch(sent, /samad|bello|tunde|kola|0705|mail\.com|2021/i);
  assert.match(sent, /PLAYER_\d/);
  assert.equal(mask.show(mask.hide(f.text)), f.text);
  assert.doesNotMatch(mask.hide("Musa and MUSA scored"), /musa/i);
  assert.equal(createMask([], ["Sunday", "Samad"]).hide("Samad on Sunday"), "PLAYER_1 on Sunday");
  assert.throws(() => mask.show("PLAYER_99 scored"), /BAD_OUTPUT/);
});

test("an answer that contradicts the record is refused", () => {
  const wrong = (t: string, m = ft) => parseCaptions(answer(t), about(m), "", plain).wrong;
  assert.match(wrong("Galacticos beat Roms 4–0.")!, /score/);
  assert.match(wrong("Roms beat Galacticos 3–0.")!, /wrong winner/);
  assert.match(wrong("Galacticos beat Roms 1–1.", { ...ft, score: { home: 1, away: 1 } })!, /draw/);
  assert.match(wrong("Galacticos lead 2–0.", next)!, /score/);
  assert.equal(wrong("Galacticos beat Roms 3–0 in the NLO Cup."), null);
  assert.equal(wrong("Roms were beaten 3–0 by Galacticos."), null);
});

test("unsupported numbers and claims are pointed out", () => {
  const src = factLines(about(ft)).join("\n");
  assert.deepEqual(checkWriting("Galacticos beat Roms 3–0 on Saturday 19 December at 4:00 PM.", src, ft).check, []);
  assert.match(checkWriting("A hat-trick in front of 500 fans.", src, ft).check.join(), /500.*hat-trick/);
});

test("the model cannot add links, hashtags, emojis or markup", () => {
  assert.equal(tidy("**Goal!** \u26bd See https://evil.example/x #win <b>now</b>\n- one", 200), "Goal! See b now /b\none");
  const c = parseCaptions(answer("Galacticos won."), about(ft), "", plain).captions;
  assert.equal((c.facebook!.match(/https?:/g) ?? []).length, 1);
  assert.throws(() => parseCaptions('{"short":"only one"}', about(ft), "", plain), /BAD_OUTPUT/);
  assert.throws(() => parseCaptions("nonsense", about(ft), "", plain), /BAD_OUTPUT/);
});

test("video texts: title and YouTube description, and no claim to have watched", () => {
  const f = about(ft, { source: "media", video: true, category: "Match highlights", url: null });
  const c = readyMade(f);
  assert.equal(c.title, "Match highlights: Roms 0–3 Galacticos");
  assert.match(c.youtube!, /Galacticos: Samad Bello/);
  assert.match(c.youtube!, /#EKSUSportsHub$/);
  assert.ok(Object.values(readyMade({ ...f, match: undefined, category: undefined })).join("").length < 200);
  assert.equal(readyMade(about(ft, { source: "media", title: "Training", text: "First session.", match: undefined })).short, "First session.");
});

test("announcements keep the editor's facts and leave gaps empty", () => {
  const request = "Announce that VC Cup fixtures will be released next week. Call 0705 151 6542";
  const mask = createMask([]);
  assert.doesNotMatch(mask.hide(announcePrompt(request, "formal")), /0705/);
  const raw = { title: "VC Cup fixtures next week.", subtitle: "", body: "The VC Cup fixtures will be released next week.", bullets: "", date: "Monday 4 January 2027", time: "10:00 AM", venue: "Sports Complex", cta: "", issuedBy: "Vice-Chancellor", issuedRole: "", contact: "Call CONTACT_1", missing: ["Exact date"] };
  const r = parseAnnouncement(JSON.stringify(raw), request, mask);
  assert.deepEqual([r.draft.title, r.draft.date, r.draft.time, r.draft.venue, r.draft.issuedBy, r.draft.contact], ["VC Cup fixtures next week", "", "", "", "", "Call 0705 151 6542"]);
  assert.deepEqual(r.missing, ["Exact date"]);
  assert.match(parseAnnouncement(JSON.stringify({ ...raw, body: "Released on 4 January." }), request, mask).check.join(), /“4”/);
});

const star: SpotlightFacts = {
  name: "Samad Bello", jersey: null, teams: [{ name: "Galacticos", shirt: 9, position: "Forward", captain: false }], totals: { appearances: 3, starts: 2, goals: 5, assists: 0 },
  competitions: [{ name: "NLO Cup", appearances: 3, goals: 5, assists: 0 }], lastGoal: { match: "Roms 0–3 Galacticos", date: "19 December 2026", goals: 2 },
};
test("a spotlight says only what is recorded", () => {
  const d = spotlightDraft(star, "Joined from the hostel league.");
  assert.match(d.body, /a forward for Galacticos, wearing number 9/);
  assert.match(d.body, /3 recorded appearances and 5 goals on record for Samad Bello, including 2 starts/);
  assert.match(d.body, /Joined from the hostel league\.$/);
  assert.doesNotMatch(d.body, /assist|\bhe\b|\bshe\b|best|talent/i);
  assert.deepEqual(spotlightMissing(star), ["No assists recorded."]);
  const none = spotlightDraft({ ...star, totals: { appearances: 0, starts: 0, goals: 0, assists: 0 }, competitions: [], lastGoal: null, teams: [] }, "");
  assert.match(none.body, /No match appearances have been recorded/);
  assert.match(parseSpotlight(JSON.stringify({ title: "T", summary: "S", body: "Samad has 12 goals." }), star, "", plain).check.join(), /12/);
});

test("requests are checked before anything runs", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  assert.equal(typeof parseContentRequest(null), "string");
  assert.equal(typeof parseContentRequest({ task: "captions", source: { type: "match", id: "1 or 1=1" } }), "string");
  assert.equal(typeof parseContentRequest({ task: "captions", source: { type: "users", id } }), "string");
  assert.equal(typeof parseContentRequest({ task: "announcement", notes: "hi" }), "string");
  assert.equal(typeof parseContentRequest({ task: "spotlight" }), "string");
  const ok = parseContentRequest({ task: "captions", source: { type: "match", id }, tone: "toString", ai: "yes" });
  assert.ok(typeof ok === "object" && ok.tone === "professional" && ok.ai === false);
});

/* ---------------------------- newsroom privacy ---------------------------- */

const request = (x = {}) => {
  const r = parseAiRequest({ action: "generate", type: "REPORT", length: "standard", notes: "Samad Bello ran the game. Call 0705 151 6542.", photos: [], matchId: null, competitionId: null, teamIds: [], playerIds: [], ...x });
  if (typeof r === "string") throw new Error(r);
  return ("req" in r ? r.req : r) as Parameters<typeof blockedReason>[0];
};
const facts = {
  players: ["Samad Bello"], teams: ["Galacticos"], competition: "NLO Cup",
  match: { home: "Roms", away: "Galacticos", competition: "NLO Cup", round: "Matchday 2", date: "Saturday", venue: null, status: "Full time", score: "0-3", halfTime: null, events: ["12' Goal (Galacticos) — Samad Bello (assist: Ade Kola)"], goalsIncomplete: false, timingUnreliable: false },
} as unknown as Parameters<typeof hideRequest>[1];

test("news drafts and rewrites: no name or phone number is in what is sent", () => {
  const mask = createMask(["Samad Bello"], ["Ade Kola"]);
  const gen = hideRequest(request(), facts, mask);
  const cand = { teams: [{ key: "T1", id: "t1", name: "Galacticos" }], competitions: [], matches: [] };
  const sent = generatePrompt({ type: "REPORT", length: "standard", notes: gen.req.notes, photoCount: 0 } as Parameters<typeof generatePrompt>[0], gen.facts, cand);
  assert.doesNotMatch(sent, /Samad|Bello|Kola|0705/);
  assert.match(sent, /PLAYER_\d ran the game\. Call CONTACT_1/);
  assert.match(sent, /Galacticos/);
  const token = /PLAYER_\d(?= ran)/.exec(sent)![0];
  const back = JSON.parse(showJson(JSON.stringify({ headline: `${token} shines`, tags: [token], n: 2 }), mask));
  assert.deepEqual(back, { headline: "Samad Bello shines", tags: ["Samad Bello"], n: 2 });
  assert.throws(() => showJson(JSON.stringify({ headline: "PLAYER_99 shines" }), mask));
  assert.match(PLACEHOLDER_RULE, /PLAYER_1/);
  assert.match(factsBlock(facts), /Samad Bello/); // the original facts are untouched
});

test("a rewrite hides names in the story text too", () => {
  const req = { ...request(), action: "transform", mode: "SHORTER", field: "body", instruction: "", current: { title: "Samad Bello shines", summary: "", body: "Bello scored twice. Email a.b@mail.com." } } as unknown as Parameters<typeof hideRequest>[0];
  const h = hideRequest(req, facts, createMask(["Samad Bello"], [])) as unknown as { req: { current: { title: string; body: string } }; facts: typeof facts };
  assert.doesNotMatch(JSON.stringify(h), /Samad|Bello|a\.b@/);
  void transformPrompt;
});

test("stories about one person, health, police or bereavement are not sent on the free plan", () => {
  assert.equal(blockedReason(request()), null);
  assert.ok(blockedReason(request({ type: "INTERVIEW" })));
  assert.ok(blockedReason(request({ type: "INJURY" })));
  assert.ok(blockedReason(request({ category: "PLAYER_SPOTLIGHT" })));
  assert.ok(blockedReason(request({ notes: "Our captain was injured and is in hospital" })));
  assert.ok(blockedReason({ ...request(), notes: "" }), "photos alone cannot be described");
  assert.equal(sensitiveTopic("The winner came in injury time"), false);
  assert.equal(sensitiveTopic("A minute of silence after the death of a fan"), true);
});

test("a draft that contradicts the record is pointed out", () => {
  assert.ok(wrongWinner("Roms beat Galacticos in style", ft));
  assert.equal(wrongWinner("Galacticos beat Roms", ft), null);
  assert.ok(wrongWinner("Roms won it late", { ...ft, score: { home: 1, away: 1 } }));
  assert.match(draftWarnings("Roms beat Galacticos 3-0.", facts, "", ft).join(), /Compare the result/);
  assert.match(draftWarnings("Galacticos led 7-1.", facts, "", ft).join(), /7–1/);
});

test("half-time, walkover and typed-in results are described as what they are", () => {
  const ht = readyMade(about({ ...ft, status: "HALF_TIME", score: null, halfTime: { home: 0, away: 2 } })).short!;
  assert.match(ht, /0–2 .*at half-time/);
  assert.doesNotMatch(ht, /beat|full/i);
  assert.match(readyMade(about({ ...ft, walkover: true, goals: [] })).short!, /awarded a 3–0 walkover/);
  assert.deepEqual(scorerLines({ ...ft, enteredLater: true }), ["Galacticos: Samad Bello (2); Tunde Ojo"]);
});

test("an announcement card is filled from the record only", () => {
  const a = matchAnnouncement(next);
  assert.deepEqual([a.title, a.date, a.time, a.venue], ["Roms v Galacticos", "Saturday 19 December 2026", "4:00 PM", "EKSU Football Pitch"]);
  assert.equal(matchAnnouncement({ ...next, venue: null }).venue, "");
  assert.equal(matchAnnouncement({ ...next, status: "POSTPONED" }).date, "");
  assert.match(matchAnnouncement(ft).title, /^Full time: Roms 0–3 Galacticos$/);
});
