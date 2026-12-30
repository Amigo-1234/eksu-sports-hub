# AI in EKSU Sports Hub

How AI is used, where it is deliberately not used, what it costs and what
protects people's data. Phases 6 to 8, 30 December 2026. Prices and Google's terms
change: check the links before relying on them.

## Principles

1. **Ordinary code first.** A database query or a validation rule is free,
   instant and right every time. AI is used only to read pictures and to write prose.
2. **AI proposes, a person confirms.** No AI answer is saved or published by itself.
3. **The model copies; code decides.** When reading a poster the model only
   transcribes. Code works out dates, teams and grounds, and asks when unsure.
4. **Same doors as everyone else.** Saving uses the existing audited database
   functions with the admin's own login. AI has no database access.
5. **There is always a way without AI.** If Gemini is down or the limit is
   reached, the same screen still works by typing or pasting.

## What exists

| Feature | Where | AI? | Saved by |
|---|---|---|---|
| News drafts, match reports, rewrites | Admin → News → editor | Yes | Admin saves and publishes |
| Automatic report drafts after full time | `src/lib/news/auto-reports.ts` | Yes | Stays a draft until an admin publishes |
| Fixtures from pasted text | Admin → Matches → Add from a message or poster | No | `admin_create_match`, after confirmation |
| Fixtures from a poster, screenshot or PDF | Same screen | Yes | Same |
| Squad from pasted text or spreadsheet cells | Admin → Squads → Paste a team list | No | Existing squad import |
| Squad from a photo | Same screen | Yes, **locked** (see Privacy) | Same |
| Captions for matches, stories, media and players | See "Content Studio" | Ready-made text: no. Rewrite: yes | Nothing is saved |
| Video title, description, YouTube text | Admin → Media → post | Same | The media post's own save |
| Announcement wording | Admin → Announcement Cards → Help me write | Yes | The card's own save |
| Player spotlight | Admin → News → Write with AI → Player spotlight | No on the free plan | Saved as a story by the admin |
| Questions in Search | `/search` | No | Nothing is saved |

## How to use the new tools

**Fixtures.** Choose the competition and stage. Paste the message and press
*Read the message*, or press *Read a poster or screenshot*. Check each row. Red
rows need an answer first (unknown team, missing date, "7:30" without morning or
evening, a fixture already on the site). Untick what you do not want, then press
*Add fixtures*. Nothing is saved before that button.

**Squads.** Copy the list or the spreadsheet cells and paste them. Names already
registered are pointed out, with the team they belong to.

**Search.** Type a question. Next match, last result, scorers, tables, groups,
top scorers, today, tomorrow, live matches and highlights are understood.

**Usage.** Admin → Settings → *AI use, last 30 days*.

## Content Studio

One caption box, opened from four places:

* **Match:** Admin → Matches → a match → News and social media → *Write caption*.
* **Story:** Admin → News → a story → *Write caption* (last saved version).
* **Media:** Admin → Media → a post, or while creating one → *Help me write…*.
  *Use as title* and *Use as caption* fill the form.
* **Player:** Admin → Players → a player → *Write caption* or *Prepare spotlight*.

It opens with **ready-made** texts for WhatsApp, Instagram, X, Facebook and a
short version (and a title and YouTube text for videos). Ordinary code builds
them from the record, so they are free, instant and work without Gemini.
*Rewrite with AI* asks for all of them in one request, in one of five tones.
Links and hashtags are always added by code.

**Checks on every AI text** (`src/lib/ai/content.ts`):

1. A score that is not in the record, a wrong winner, a winner in a draw, or a
   score for an unfinished match: the text is **thrown away**.
2. A number, or a claim such as "hat-trick" or "unbeaten", that is not in the
   facts or notes: the admin is warned.
3. Links, hashtags, emojis and markup written by the model are removed.
4. In announcements, a date, time, place, issuer or contact that the admin did
   not write is left empty.

These checks cannot catch every mistake, such as a wrong word that carries no
number. Someone must read the text.

**Scorers** appear only when every goal is recorded with a name. Goals entered
after the match have no minutes. A fixture whose kick-off has passed without a
result is never called "next up" or "played".

**Names.** Before anything is sent, registered players' names, phone numbers,
email addresses and matric-like numbers become placeholders (PLAYER_1), and are
put back in the answer. If the list of names cannot be read, nothing is sent.
Names of people who are not registered players are not recognised. Content about
one person (spotlights, interviews, portraits) is not sent on the free plan.
The newsroom follows the same rules: see "Newsroom privacy".

**Videos.** Nobody at Google sees the video. The model is told it has not seen
it and works from the title, notes and linked records.

## Newsroom privacy (Phase 8)

News drafts, rewrites and automatic reports are older than the Content Studio and
used to send names and story photos. On the free plan they now follow
`src/lib/news/ai/privacy.ts`:

| What | On the free plan |
|---|---|
| Registered players' names, phone numbers, emails, matric-like numbers | Replaced before sending, put back in the answer |
| Story photos | Never sent; the admin describes each photo |
| Interviews, injury news, player spotlights | Refused, with a way to write without AI |
| Text about health, police or a bereavement | Refused in the newsroom, captions and announcements |
| Fixture posters | The admin can cover faces and must confirm that nothing private is visible; the server refuses without it |
| List of names cannot be read | Nothing is sent |

Removing a name does not always make a text anonymous, which is why whole
subjects are refused. The word check is a list, so it can miss an unusual wording.
Names of people who are not registered players (coaches, officials, guests) are
**not** recognised: admins must leave private details out.

A manual draft that names the wrong winner, or a score that is not in the record,
gets a warning under "Check before publishing". An automatic report with the wrong
winner is thrown away.

## Match facts and graphics (Phases 8 and 9)

Line-up, table and top-scorer graphics use no AI (docs/ROADMAP.md, Phase 9).

`matchFactsOf()` (`src/lib/ai/match-facts.ts`) is the one source for captions,
drafts, announcement cards and graphics. It separates scheduled, no result yet,
live, half-time, full time, postponed, cancelled, abandoned and walkover. Graphics
and "records needing attention" use **no AI**.

## Architecture

```
admin screen ─► /api/admin/news-ai   (drafts)          ┐
admin screen ─► /api/admin/ai-read   (pictures)        ├─► src/lib/ai/gemini.ts ─► Google
admin screen ─► /api/admin/ai-content (wording)        │
full time    ─► src/lib/news/auto-reports.ts (drafts)  ┘        │
                                                                 └─► news_ai_usage (counts only)
answer ─► checked and cleaned ─► form on screen ─► admin confirms ─► audited database function
```

| File | Job |
|---|---|
| `src/lib/ai/gemini.ts` | Key, model, fallback model, timeouts, limits, usage log, error messages |
| `src/lib/ai/extract.ts` | Prompts and answer schemas for pictures; cleaning of answers |
| `src/lib/ai/content.ts` | Content Studio: ready-made texts, prompts, name hiding, fact checks |
| `src/lib/ai/names.ts` | Registered names to hide; throws when unreadable |
| `src/lib/news/ai/privacy.ts` | What the newsroom may send on the free plan |
| `src/lib/ai/content-server.ts` | Reads the public facts for a match, story, post or player |
| `src/components/admin/CaptionStudio.tsx` | The caption box |
| `src/lib/ai/pricing.ts` | Estimated cost from token counts |
| `src/lib/admin/fixture-import.ts` | Dates, times (WAT), teams, grounds, duplicates, row checks |
| `src/lib/name-match.ts` | Matching a written name to existing teams |
| `src/components/admin/PictureReader.tsx` | Shrinks the picture, removes its metadata, lets the admin cover areas |
| `src/lib/ask.ts` | Works out what a search question wants |

**Adding a feature:** call `assertAdmin()` and `isSameOrigin()`, then
`checkLimits()`, `withInFlight()`, `callGemini()` with a schema, check the
answer with a pure tested function, and `logUsage()` for success and failure.
Add the action to `AiAction` and to the check on `news_ai_usage.action`.

**Models.** `GEMINI_MODEL` (Render uses `gemini-3.5-flash-lite`), with one try on
`GEMINI_FALLBACK_MODEL` when Google is overloaded. Pictures are read at temperature 0.

## Costs and limits

Today the Google project is meant to run on the free plan, where nothing is
charged. The figures below are **estimates** of the cost with billing on, using
`gemini-3.5-flash-lite` at $0.30 (input) and $2.50 (output) per million tokens.
Token counts are assumptions until the Settings card shows real use.

| Action | Tokens assumed (in + out) | Each | 100 | 1,000 |
|---|---|---|---|---|
| Read a poster | 2,000 + 1,500 | $0.004 | $0.44 | $4.35 |
| Read a squad photo | 2,000 + 2,000 | $0.006 | $0.56 | $5.60 |
| News draft with photos | 4,000 + 2,000 | $0.006 | $0.62 | $6.20 |
| Captions, all channels | 1,100 + 900 | $0.003 | $0.26 | $2.58 |
| Video texts | 1,200 + 1,300 | $0.004 | $0.36 | $3.61 |
| Announcement | 900 + 400 | $0.001 | $0.13 | $1.27 |
| Ready-made captions, spotlights on the free plan | none | $0 | $0 | $0 |
| Pasted text, Search questions | none | $0 | $0 | $0 |

* 10 requests a day is about $0.06 a day, or under $2 a month.
* The site limit of 150 a day is about $0.93 a day, or $28 a month, if it were
  reached every day. Long answers can cost more.
* `gemini-3.8-flash` costs more: $1.50 and $7.50 per million from 1 January 2027.

**Limits:** 6 requests a minute and 60 a day for each admin, 150 a day for the
site, one at a time per admin, 3 MB per file, 5 PDF pages. The day starts at
midnight WAT. If use cannot be checked, the request is refused.

**Abuse risk:** low. Only signed-in admins can start a request, and no public
page can. With billing on, also set a budget alert in Google Cloud.

Sources: [prices](https://ai.google.dev/gemini-api/docs/pricing),
[rate limits](https://aistudio.google.com/rate-limit).

## Privacy and security

* **Free plan and personal details.** Google's
  [terms](https://ai.google.dev/gemini-api/terms) for unpaid use say people may
  read what is sent, that it may be used to improve products, and that personal
  information must not be sent. Squad photos are therefore refused by the server
  unless `GEMINI_PAID=1`. Set that only when billing is really on.
* **Open point:** the newsroom sends story photos and published player names to
  the same free plan. This was so before Phase 6. The owner should decide
  whether to accept it, leave photos out, or turn billing on.
* **No public AI.** The same terms rule out services likely to be used by people
  under 18. That is one reason Search answers questions with ordinary code.
* **Never sent:** matric numbers from our records, registration records, contact
  details, visitors' questions. A picture can show anything, so the admin can
  cover areas of a squad photo first; covered pixels are black before upload.
* **Never kept:** uploaded pictures are held in memory for one request.
* **No face recognition.** Prompts forbid identifying people by their looks.
* **Instructions hidden in a picture.** The model has no tools and no data. The
  answer must fit a schema, is stripped of markup and cut to length, and then
  waits for the admin. The worst result is wrong words on the form.
* **Keys** stay on the server. Only admins can call the AI routes, from our own site.
* **Log:** who, when, kind, model, tokens and result. No content. Rows cannot be
  edited or deleted through the site.
* **Records:** AI cannot approve players, clear screening, change squads, or
  enter goals, cards or results.

## Opportunities, ranked

"AI?" says whether AI is truly needed. Time saved is a judgement, not a measurement.

| # | Priority | Opportunity | Problem today | Proposal | Time saved | Reuses | Effort | Running cost | Main risk | AI? |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | High, **done** | Fixtures from messages and posters | Typed one at a time | Read, check, confirm | High on fixture days | `admin_create_match` | Medium | Text free; poster under 1 cent | Wrong date: always confirmed | Pictures only |
| 2 | High, **done** | Questions in Search | Visitors hunt through pages | Answer with a link | Medium, for every visitor | Search, public data | Medium | None | Misread question | No |
| 3 | High, **built, locked** | Squad from a photo | Paper lists retyped | Read, flag unsure rows, confirm | High in registration weeks | Squad paste | Low | About 1 cent | Personal details | Yes |
| 4 | High, **done** | Already-registered warning | Same player entered twice | Look up names while pasting | Medium | Player records | Low | None | None new | No |
| 5 | High, exists | Match reports and previews | Writing takes long | Drafts from official records | High | Newsroom | Done | Under 1 cent | Invented detail: facts only, reviewed | Yes |
| 6 | Medium, **done** | Social captions and video descriptions | Written again for each channel | Button in the existing editor | Medium | `callGemini`, news facts | Low | Under 1 cent | Tone | Yes |
| 7 | Medium, **done** | Announcement Card text | Written by hand | Shorten a finished story | Low | Newsroom rewrite | Low | Under 1 cent | None new | Helpful |
| 8 | Medium, **done** | Player spotlight | No ready format | Article type using recorded statistics | Medium | Newsroom | Low | Under 1 cent | Praise beyond the record | Yes |
| 9 | Medium | Excel upload | Cells are copied and pasted | Read .xlsx in the browser | Low | Squad paste | Medium | None | New dependency | No |
| 10 | Medium | Missing scorers and results reminders | Gaps stay open | Keep on the dashboard, add a weekly list | Medium | Dashboard, Matchday Control | Low | None | None new | No |
| 11 | Low | Picture descriptions for blind readers | Often empty | Suggest when a photo is added | Low | Newsroom photos | Low | Under 1 cent | Naming the wrong person | Helpful |
| 12 | Low | Search titles and descriptions | Already part of drafts | Nothing more | None | Newsroom | Done | Included | None | Yes |
| 13 | Not recommended | Admin chat assistant | Dashboard already shows what is missing | Improve the dashboard | None | Dashboard | High | Ongoing | Wide data access | No |
| 14 | Not recommended | Matchday assistant writing events | Operators record live | Keep one-tap recording | Negative | Operator console | High | Ongoing | False official records | No |
| 15 | Not recommended | Public chatbot | Search now answers | None | None | None | High | Open-ended | Terms, wrong answers | No |
| 16 | Not recommended | Eligibility or document checks by AI | Registrar checks | Clear checklists | None | Registration | High | Ongoing | Unfair decisions, private papers | No |
| 17 | Not recommended | Face recognition | None | None | None | None | None | None | Ruled out | No |
| 18 | Not recommended | AI match predictions | Fans predict themselves | Keep the Prediction League | None | Prediction League | Medium | Ongoing | Looks like betting advice | No |

By role: admins gain from 1, 5 and 10; team leaders and registrars from 3, 4
and 9; media reps from 5 to 8; supporters and first-time visitors from 2.
Operators need speed and certainty, so they get no AI.

## Tests

`npm run test:ai` covers reading messages, dates, times, unknown and ambiguous
teams, duplicates, bad model answers, ID numbers, prices and search questions.
`npm run test:aicontent` covers captions, hidden names, wrong scores and winners,
announcements and spotlights. `npm run test:newsai` covers the newsroom. `supabase/tests/26_news_ai.test.sql`
covers the usage log and needs a local database.

Not yet tested: a real answer from Gemini for posters, captions or announcements
(quality and speed), and the new screens with a real admin login. The key exists only on Render.
