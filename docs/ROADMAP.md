# EKSU Sports Hub — development roadmap

Living document. Newest phase first. Production: Render (free plan, 512 MB),
Supabase. Deploys go out by pushing to `main`.

## Admin workspace redesign (30 Dec 2026)

The whole of `/admin` rebuilt for a PC. Plan, audit and before/after figures:
[ADMIN-REDESIGN.md](ADMIN-REDESIGN.md). How it works: [ADMIN.md](ADMIN.md).

- New menu, toolbar, search across records and pages, Create menu, tabs, shorter
  dashboard, record pages in sections, lists with filters in the address and page links.
- No database change, no new way to write, no address removed.
- Checked: 20 test suites, types, lint, build, 53 of the 57 kinds of admin page in a
  practice copy, and 17 interaction tests in Chromium and WebKit.
- Not checked: one application, registration, registration window and announcement card
  (only small style changes there), a real signed-in administrator session, a real Windows PC, saving on
  production. `test:backend` and `test:db` need a private test database and were not run.

Next, if wanted: drafts and submitted media in search; sorting by more columns.

## Phase 14 — Postpone and reschedule several matches (30 Dec 2026)

### Shipped
* **Postpone several** (`/admin/matches/break`): choose a competition, choose matches
  one by one or up to a day, give a public reason, type POSTPONED. For league breaks,
  bad weather and new timetables.
* **Set new dates** on the same screen for every postponed match. Past dates are
  refused. A team with two matches in a day, a shared ground and time, and night
  kick-offs are warned about, across all competitions.

### Rules to keep
* Each match goes through the existing audited forms (`admin_set_match_outcome`,
  `admin_reschedule_match`), one at a time. The first failure stops the rest.
* Overdue matches are never chosen automatically: they may have been played.
* No date is suggested. Alerts are unchanged: followers may get one for each
  postponed match that is still to come.

### Not tested
* A signed-in admin session, a real iPhone.

### Waiting
* The MSSN League is on a New Year break. The owner is confirming with the
  organisers; no MSSN record was changed.

## Phase 13 — Honest tables and match pages (30 Dec 2026)

### Shipped
* **Tables say when results are missing** (home, league, team and table pages): the
  number of matches that were due and have no result, with a link to them.
* **Top scorers say what is missing**: goals without a named scorer, and matches
  without a result.
* **Overdue match pages** say "Result not recorded yet", not "Match not started".
  The predicted line-up, prize banner and match vote are closed for them.
* **Moved fixtures**: an overdue fixture whose teams finished a later match in the
  same competition gets an "Already played?" warning on *Enter missing results*. It is
  left out of the organisers' message, pasted results and the public counts.
* **Team names** in tables use two lines on phones, so "DARUL …" teams can be told apart.
* **Dashboard**: "See all" for missing results and scorers opens the bulk screens.

### Rules to keep
* `src/lib/missing-results.ts` counts gaps. It never estimates a score or position.
* Knockout matches and matches between groups never count in a group table's note.
* The notes disappear by themselves when the results are entered.

### For the owner to check
* The MSSN League says "10 teams, 45 matches", but the record has 11 teams and 47
  matches. UGMU has one match (DARUL SAADAH v UGMU). If that was a friendly, it
  should not count in the table. Nothing was changed.
* Two overdue MSSN fixtures of 28 Nov look moved and already played: Iworoko Humah v
  Darul Hudah (played 12 Dec) and Darul Sunah v Satellite Humah (played 11 Dec).
  Cancel the old ones if so.
* Darul Hudah v Shonibare has no fixture in the league.

## Phase 12 — Ask and collect missing records (30 Dec 2026)

### Shipped
* **Ask someone for these** (on *Enter missing results* and *Name missing scorers*):
  a ready message with the matches on the screen, up to 20, to copy or send on
  WhatsApp. It has teams, dates and scores only, never player names.
* **Results replies**: a date line in the message now tells two meetings of the same
  teams apart. Walkovers and matches not played are listed for the admin to handle.
* **Scorers replies**: a filled-in message fills in the names on the scorers screen.

### Rules to keep
* A name is used only when it fits exactly one player of that team for that match.
  Misspelt, shared or doubtful names are listed, never matched to the closest one.
* A reply only fills in the form. Every match is still confirmed and audited.

### Not tested
* A signed-in admin session, a real reply from an organiser, a real iPhone.

### Next
1. Send the messages: MSSN League first (18 results), then ENS Unity Cup.
2. Send the photo message, starting with the Galacticos squad.

## Phase 11 — Missing scorers and photo permissions (30 Dec 2026)

### Shipped
* **Name missing scorers** (`/admin/matches/scorers`): every finished match with a goal
  that has no real name, on one screen. Choices come from the confirmed line-up, or
  the squad when there is none. Saved through `admin_assign_event_player`, with the
  source in the audit log. The score never changes here.
* **Player photos** (`/admin/players/photos`): who in a squad has a photo with
  recorded permission, and a ready message to ask for one (copy or WhatsApp).

### Rules to keep
* A scorer is never suggested or guessed. "Not known" stays empty.
* Goals reported as unknown are kept in their own tab, not treated as mistakes.
* Players under 18 need a parent or guardian to agree to a photo.

### Not tested
* A signed-in admin session (saving a scorer, the real squad lists), a real iPhone.

### Next
1. Enter the missing results and scorers from a real source.
2. Send the photo message, starting with the Galacticos squad.

## Phase 10 — Missing results, photos with permission, new graphics (30 Dec 2026)

### Shipped
* **Enter missing results** (`/admin/matches/results`): every fixture that should be
  over, on one screen. A pasted message can fill in scores; each result is checked
  and saved on its own through `admin_record_result`. Scorers are added afterwards.
* **Player photo library** (player page → *Photo for graphics*): one photo per
  player, with who gave permission, when and how. Private bucket, admin-only route,
  audited, deleted when permission is withdrawn. Hidden photo details are removed.
* **Player of the match graphic** (match page → graphics): the winner of the fans'
  vote after it closes. Open votes, ties and stand-in names are refused.
* **Round-up graphics** (`/admin/matches/round-up`): results or fixtures of a weekend
  or seven days, split into several pictures when needed.

### Database
* `supabase/migrations/20261230230000_player_photos_quiet_results.sql` was run by the
  owner on 30 Dec. It stores the photos and stops "Full time" alerts for fixtures due
  over 12 hours ago.

### Rules to keep
* A photo is linked by player record, never by face. In line-ups it follows the shirt
  number on the confirmed sheet; for scorers, only when one scorer has that name.
* Pasted results fill in a form. Nothing is saved without a check for each match.

### Not tested
* A signed-in admin session (saving a result or a photo), a real iPhone. The SQL was
  run against a small stand-in database, not a copy of the real one.

### Next
1. Enter the missing results and scorers; then the round-ups and tables are complete.
2. Collect photo permissions, starting with the Galacticos squad.
3. Top scorers by stage, if organisers ask for it.

## Phase 9 — Line-up, table and scorer graphics; record quality (30 Dec 2026)

### Shipped
* **One Graphics Studio.** Match, line-up, table and top-scorer graphics share one
  editor (`StudioShell.tsx`): preview, sizes, colours, export, download, sharing.
* **Line-up graphics** (match page → *Create lineup graphic*): formation on a pitch,
  starting list, premium. Confirmed line-ups only; a draft never reaches the page.
  A sheet without positions gets a list, or an arrangement for that picture only.
* **League table graphics** (competition page → *Create table graphic*): compact or
  full, one stage and group at a time, with the reading time and "Provisional",
  "Final" or "Before the first match" printed on it. Ranks come from `standings`.
* **Top-scorer graphics** (competition page → *Create top scorers graphic*):
  leaderboard or premium. Ties, players cut by the limit and goals without a named
  scorer are said on the picture. Stand-in players are left out.
* **Records needing attention**: three levels (urgent, should be fixed, known gap),
  filters, and "4 of 5 complete" for each match, also on the match page. Explained
  gaps, emergency overrides, walkovers and replayed fixtures are no longer errors.

### Rules to keep
* Registration photos are identity checks and never go in a graphic.
* Nothing in the graphics code ranks a team or a player.

### Waiting for the owner
* Done on 30 Dec: `20261230220000_standings_table_stages.sql` (knockout results no
  longer count in group tables).

### Not tested
* A signed-in admin session, a real iPhone (Safari's engine was tested on a Mac),
  and the migration (no local database).

### Recommended for Phase 10
1. Enter the missing results, then the missing scorers.
2. A photo library with written consent, chosen per player.
3. Player-of-the-match and weekend round-up graphics on the same editor.
4. Top scorers by stage, if organisers ask for it.

## Phase 8 — Matchday graphics and records (30 Dec 2026)

### Shipped
* **Newsroom privacy**: names, contacts and photos no longer reach Google on the
  free plan (docs/AI.md, "Newsroom privacy").
* **Match graphics** (Admin → Matches → a match → *Create match graphic*). Five
  designs: matchday, upcoming fixture, half-time, full time, premium. Three
  colours. PNG at 1080×1350, 1080×1080 and 1080×1920, or double size. Drawn in the
  admin's browser; the server only re-reads the record before each export.
* **Prepare matchday content** (`/admin/matches/[id]/content`): graphic, caption,
  story draft, announcement card and media post from one record. Nothing publishes itself.
* **Records needing attention** (`/admin/matches/attention`): missing results,
  goals that do not match the score, unnamed scorers, missing line-ups, fixture
  details and reports. Built when opened, last 7 days by default: the weekly review.

### Rules to keep
* Teams, score, scorers, date and ground are never typed into a graphic.
* No full-time design unless the record says full time; no half-time score unless
  the match is at half-time or every goal has its real minute.
* Scorers appear only when every goal has a name.
* Files: `src/lib/graphics/`, `src/components/admin/graphics/`,
  `src/lib/admin/record-issues.ts`. Tests: `npm run test:graphics`.

### Not tested
* A signed-in admin session, a real Gemini answer, iPhone Safari.
* The admin area has one (light) theme, so there is no dark version to check.

### Recommended for Phase 9
1. Clear the missing results and unnamed scorers: every output depends on them.
2. Line-up and squad graphics from confirmed line-ups.
3. League table and top-scorer graphics.
4. Player photos with consent, then player-of-the-match graphics.

## Phase 7 — Content Studio (30 Dec 2026)

Details, checks and costs: **docs/AI.md**, "Content Studio".

### Shipped
* **Captions** for matches, stories, media posts and players: WhatsApp,
  Instagram, X, Facebook and short. Ready-made from the record without AI; Gemini
  offers another wording in five tones.
* **Video texts** in the media composer: title, short and YouTube description.
* **Help me write** on Announcement Cards fills the existing fields, with undo.
* **Player spotlight** in the news editor and from a player's page. Without AI on
  Google's free plan, because it is about one person.
* AI text that contradicts the record is refused. Players' names are hidden
  from Google.
* The announcement editor no longer scrolls sideways on phones.

### Phase 6 check
* `20261230100000_ai_usage_actions.sql` was applied by the owner on 30 Dec.
* Passed: importer rules for dates, times, spellings and duplicates, limits and
  cost sums (automated tests); live Search answers.
* Still unverified: real poster reading and a real fixture save (need an admin login).

### Waiting for the owner
* Run `20261230200000_ai_content_actions.sql` (optional: names the new requests in
  the usage card).
* Decide on Google billing (see docs/AI.md, Privacy).

### Recommended for Phase 8
1. Try the tools on real matches for two weeks, then adjust the wording.
2. Hide players' names in the news drafts too, as the captions already do.
3. Weekly list of missing results and unnamed scorers: captions can only name
   scorers that are recorded.
4. Save a caption as a ready-to-print score card from the same facts.

## Phase 6 — AI where it helps (30 Dec 2026)

Design, costs, limits, privacy and the full ranked list: **docs/AI.md**.

### Shipped
* **Fixtures from a message or poster** (Admin → Matches → "Add from a message or
  poster"). Pasted text is read by ordinary code; posters, screenshots and PDFs by
  Gemini. Every row is matched to existing teams, checked for duplicates and
  missing times, and saved only when the admin confirms, through `admin_create_match`.
* **Squad paste**: warns when a name is already registered. Reading a list from a
  photo is built but locked until `GEMINI_PAID=1` (personal details).
* **Questions in Search** ("When do Galacticos play next?"). No AI: the answer
  comes from the public records and links to the page it came from.
* **One Gemini service** (`src/lib/ai/`) for the newsroom and the picture reader,
  with shared limits. "AI use, last 30 days" is on Admin → Settings.

### Not tested
* A real Gemini reading of a poster (the key exists only on Render), a real save
  by a signed-in admin, iPhone Safari, and the changed pgTAP file (no local database).

### Waiting for the owner
* Decide on Google billing, which would unlock squad photos.

### Next
1. Social captions, video descriptions and Announcement Card text inside the
   existing news editor and Media screens.
2. Player spotlight as an article type.
3. Upload of Excel files, if copying the cells and pasting proves not enough.

## Phase 5 — Performance, UI refinement & stability (25 Dec 2026) ✅

### Found
* `/results` and `/fixtures` rendered up to 200 matches at once, and anything
  older than the newest 200 results could not be reached from the list.
* Their queries carried the current time to the millisecond, so no cached copy
  was ever reused: every view went to the database and wrote a new cache file.
* `/players` rendered every player (1,000+) and rebuilt the name directory on
  each request.
* `/news` **pages** were caught by the day-long browser cache meant for news
  **photos**: a returning reader could see yesterday's list.
* News category filters only searched the page being shown.
* The header read cookies and live matches on the server, so no public page
  could be cached. The realtime library (≈63 KB) was on every page with a match row.
* Desktop: the footer appeared, then jumped, while pages streamed in (CLS 0.086).

### Shipped
* **Lists**: 30 fixtures/results, 48 players, 12 stories, 10 media posts a page,
  counted and cut by the database. Page numbers, filters, date jump and player
  search are links and GET forms; these pages are sent complete, so they work
  with JavaScript off. `src/lib/paging.ts`, `components/ui/Pager.tsx`,
  `components/match/MatchListPage.tsx`. Every player is still on a page and in the sitemap.
* **Caching**: `PublicShell` is now the same for everyone. Theme: `THEME_SCRIPT`
  before first paint. Live count and "new article" dot: `/api/shell` (one
  database read per 15 s at most; no timer in the browser). Articles, player
  profiles and media items are kept ready-made (rebuilt in the background after
  30 seconds to 5 minutes), dropped at once by admin changes, never served older than 30 minutes (`expireTime`).
* **JavaScript**: Supabase loads only when a page has live data; match lists read
  `components/realtime/scores-context.ts`. Comments load as the reader nears them.
  `IntentLink` prefetches on touch/hover instead of once per visible row.
* **News**: photo with the headline under it, one card design, category plus
  competition/team, whole articles (no "See more"), "In this story" links,
  related stories by match, competition and team. Likes stay on the article;
  the per-card like bar (one request per card) was removed. In the editor, a
  paragraph starting with `## ` becomes a section heading.
* **Media Centre**: see docs/MEDIA.md.
* **Shared**: one chip, date and page-number style; page headers everywhere;
  readable selected states in dark mode; desktop header fits at 1024 px.
* **Database**: `20261225160000_force_media_rls.sql` (row security forced on the
  three media tables, as on all others). Index and `pg_net` notices reviewed and
  left: tables hold hundreds of rows, and `pg_net` cannot be moved in place.

### Before → after (production, throttled mobile; before: single run, after: median of 3)

| Page | Largest paint | Page elements | JavaScript |
|---|---|---|---|
| Home | 4.3 → 2.5 s | 2,333 → 951 | 253 → 258 KB (live matches need it) |
| Results | 3.4 → 1.6 s | 4,295 → 1,292 | 241 → 185 KB |
| Players | 4.2 → 1.4 s | 5,516 → 760 | 167 → 178 KB |
| News | 2.7 → 1.8 s | 364 → 349 | 241 → 178 KB |
| Galacticos | 3.6 → 1.6 s | 1,051 → 979 | 253 → 192 KB |

Layout shift 0 on all; the Galacticos page (0.065) was a follower count that
arrived late and wrapped the buttons onto a new row. Lab figures through a test
proxy, not visitor data. The host sleeps when idle: the first visit after a
quiet spell still waits for it to start.

### Rules to keep
* Never read cookies, headers or match data in `PublicShell`.
* Never put a precise "now" in a cached database request; round it.
* `loading.tsx` is per section on purpose: Fixtures, Results, Players, News and Media have none.

## Phase 4 — Product review: speed, first visit, data accuracy (25 Dec 2026) ✅

Method: measured first (throttled mobile: 1.6 Mbps, 150 ms RTT, 4× CPU;
Render metrics and logs; `pg_stat_statements`; Supabase advisors), then fixed
the largest measured costs. Every change is reversible; no data was changed.

### Audit findings

| # | Finding (measured) | Decision |
| --- | --- | --- |
| 1 | New visitors met a full-screen name form (no skip on step 1), then 4 onboarding slides incl. a 1.9 s logo intro, before any score. Google treats landing-page interstitials as intrusive. Its 75 KB backdrop photo loaded on every first visit. | **Simplify**: both wait for engagement (2nd page or 30 s), never for crawlers; CSS backdrop; intro slide removed. Name form itself kept (owner decision pending, see below). |
| 2 | AdSense ≈ 230 KB JS + extra requests on every page, loaded right after hydration. In-page unit rendered a blank 390 × 390 px square while the site is "Getting ready". | **Optimise**: script `lazyOnload`; in-page units behind `NEXT_PUBLIC_ADSENSE_SLOTS=on` (set after approval). Site-wide script (needed for review) always loads. |
| 3 | `public_player_index` returns 1,035 rows but PostgREST caps at 1,000: 34 players missing from `/players`, search and the sitemap. | **Fix**: paged reads. |
| 4 | `public_match_feed` ≈ 95k calls, ~55 ms each; events built through nested SECURITY DEFINER helpers (not inlinable). Match pages read it twice (page + metadata); pre-match pages up to 10 more times (predicted XI). | **Fix**: per-request dedupe, cached history reads, set-based SQL (migration `20261225140000`, identical JSON for all 139 public matches; warm 29.7 → 7.5 ms). |
| 5 | Live matches fetched fresh 3× per homepage view (header badge, page, live table). | **Optimise**: per-request dedupe of identical match-list reads. |
| 6 | Homepage "Results" showed 5 "No result" fixtures; table preview was an all-zero group table. | **Improve**: results with an outcome; table from a league with played matches; label "Result pending". |
| 7 | Operator console wrote queued actions after a 150 ms debounce, no flush on page hide. | **Fix**: intents written at once; flush on `pagehide`/`visibilitychange`. |
| 8 | Font swap re-wrapped text on slow connections (CLS up to 0.116). Barlow 600 unused. | **Optimise**: Inter `display: optional`; drop Barlow 600. |
| 9 | `/players` renders 1,034 rows (5.5k nodes; 600 ms blocking on a throttled phone). | **Optimise**: `content-visibility: auto` per team. |
| 10 | 5 RLS policies re-evaluated `auth.uid()` per row (advisor). | **Fix** in the same migration. |

### Measured, no change needed (KEEP)

* Render memory steady at 290–310 MB RSS (heap 110–135 MB) over 19 h; CPU ≈ 3.5 %; bandwidth 12–15 MB/h. Dispatcher runs once a minute (no loop).
* First-party JS is small (~17 KB shell); ~140 KB is React/Next itself. Polyfills load only in old browsers.
* Link prefetches fetch the route tree only (~190 B, ~6 ms) — no page renders or DB reads.
* Security: every `admin_*`/staff SECURITY DEFINER function checks the role; public functions and anon-readable columns expose no matric numbers, contacts or documents; storage policies correct (registration documents admin-only, media uploads uploader/admin, reps upload to their team folder only).

### Before → after (production, throttled mobile, single runs; TTFB varies ±0.5 s)

| Page | LCP before | LCP after | Images before → after | Fonts |
| --- | --- | --- | --- | --- |
| `/live` | 3.8 s | 2.4 s | 91 → 14 KB | 91 → 77 KB |
| `/fixtures` | 3.6 s | 2.1 s | 94 → 17 KB | 91 → 77 KB |
| `/media` | 3.2 s | 2.2 s | 91 → 14 KB | 91 → 77 KB |
| `/teams/eksu-galacticos` | 3.7 s | 3.3 s | 108 → 31 KB | 91 → 77 KB |

Local production build after the changes (same throttling): homepage LCP
2.4 s, TBT 71 ms (production before: 5.6 s, 658 ms); CLS 0 on `/`,
`/players`, `/about` and the team page.

Production after all six deploys (25 Dec, medians of 3 runs, same throttling):

| Page | TTFB | LCP | TBT | CLS |
| --- | --- | --- | --- | --- |
| `/` | 0.43 s | 3.4 s | 128 ms | 0 |
| `/live` | 0.58 s | 2.3 s | 74 ms | 0 |
| `/fixtures` | 0.36 s | 2.0 s | 68 ms | 0 |
| `/table` | 0.75 s | 2.0 s | 38 ms | 0 |
| `/results` | 0.37 s | 3.9 s | 158 ms | 0 |
| `/teams/eksu-galacticos` | 0.15 s | 3.6 s | 85 ms | 0.064 |
| match page | 0.15 s | 2.4 s | 128 ms | 0 |
| `/players` | 2.0 s | 4.0 s | 112 ms | 0 |
| `/news` | 0.80 s | 3.9 s | 58 ms | 0 |
| `/about` | 0.15 s | 0.9 s | 34 ms | 0 |

Total bytes per page are still ≈ 400–500 KB: AdSense still loads, only later.
Open: team-page CLS 0.064 in production (0 locally); `/players` server time 2 s.

### Next priorities (ranked: impact ÷ effort, risk noted)

1. **Owner decision — name form**: add "Not now" to step 1 (more visitors reach content; fewer names collected). Low effort.
2. **Enter the 5 pending results** (EKSU v Agbana semi-final, Aduralere v Igede, Fountain v Galacticos, two MSSN games) — Admin → Dashboard → "Past fixtures without a result".
3. **Turn on leaked-password protection** (Supabase → Auth → Passwords). One click.
4. **Static rendering for non-live pages** (`/about`, `/privacy`, news, player pages): the public shell reads the theme cookie and live count, so every page renders per request. Move theme to a pre-paint script and the badge to the client; medium effort, medium risk.
5. **Paginate `/results`** (4.3k nodes, 65 KB HTML) — low effort.
6. From Phase 2: bulk fixture creation, duplicate-player warning, static news → CMS.

## Phase 3 — Media Centre & team media representatives (Dec 2026) ✅

Details: [MEDIA.md](./MEDIA.md).

### Audit findings

| # | Finding | Decision |
| --- | --- | --- |
| 1 | Only admins could add content; teams' own photos/videos reached the site by WhatsApp. | New `MEDIA` role, team-scoped, submit-only. |
| 2 | One public bucket (`news-media`, 3 files, ~6.5 MB); uploads went through the Render server (5 MB cap). | Private upload bucket + public bucket; uploads go browser → Storage directly; no Render disk or memory. |
| 3 | No video support. | YouTube embeds via a provider registry; nothing stored by us. |
| 4 | News CMS (`news_posts`) already handles stories, images, team/player/competition links and AI drafting. | Reused: story proposals become newsroom drafts with contributor credit. No second CMS. |
| 5 | Supabase is on Pro (100 GB storage / 250 GB egress included). | No new paid service; images served from the storage CDN without transformations. |

### Shipped

* Public **Media Centre** `/media`, item pages `/media/[slug]`, media sections
  on team, match, player and competition pages, nav entry, sitemap, JSON-LD.
* **Media desk** `/media-desk` for representatives (mobile-first): submit
  photos (multi-upload, compression, progress, captions, drafts), YouTube
  videos (preview), story notes; status and feedback; revise.
* **Editorial inbox** `/admin/media`: statuses, review page with preview,
  checks, edit, approve / request changes / reject / publish / unpublish /
  remove / send to newsroom, history; representatives page (invite, assign,
  reassign, suspend, revoke, history); dashboard task.
* Migrations `20261223120000_media_centre.sql`, `20261223120100_media_centre_rpcs.sql`
  (additive). Tests: `npm run test:media`.

### Not in this release

Raw video hosting (provider abstraction is ready), automatic approved-channel
checks (editors verify the channel at review), email notifications to reps.

## Phase 1 — Holiday release: admin & matchday workflow (Dec 2026) ✅

### Audit findings

| # | Problem | Impact |
| --- | --- | --- |
| 1 | Running a match meant visiting 4–6 separate pages (fixture, assignments, two line-up pages, live monitor, match page, news) with no single "what is left?" view. | Slow on matchday, easy to miss a step. |
| 2 | Dashboard "Needs attention" showed only the **first** past fixture without a result, warned about operators only inside 3 h, and had no line-up, report or news-draft items. | Unfinished work stayed invisible. |
| 3 | Readiness rows linked to the long match page, not to the item that was missing. | Extra scrolling, especially on a phone. |
| 4 | No way to reuse a fixture's settings; every fixture was typed from scratch. | Repeated input; wrong venue/time. |
| 5 | "To do" content sat in the right column, below everything else on mobile. | On iPhone the most important panel was at the bottom. |
| 6 | Match page sections (officials, edit fixture) had no anchors, so nothing could deep-link to them. | Links couldn't land on the fix. |

Already good and kept as is: line-up builder (incl. "use last line-up" template,
provisional players, audited corrections), event-based corrections (void, never
delete), operator console, audit log, RLS + `require_admin()` RPCs.

### Shipped

* **Matchday Control Centre** — `/admin/matchday`. Pick or search a match →
  ordered checklist with a ready-for-kick-off verdict that mirrors the database
  rules (primary operator + two confirmed line-ups, or the audited override).
  Inline operator assignment, line-up shortcuts, report draft, links to the
  full match page, public page and "Duplicate fixture". Mobile-first: the
  selected match shows first, the list below. A 30 s refresh runs only while
  the selected match is live.
* **Dashboard "To do"** — grouped, actionable lists, urgent first, each item
  linked to the exact fix (e.g. the away line-up page, `#events`, `#fixture`).
  Shown first on mobile.
* **Duplicate fixture** — `/admin/matches/new?from=<id>` pre-fills competition,
  stage, group, round, venue and kick-off.
* Match page: "Matchday checklist" and "Duplicate" buttons; `#officials` and
  `#fixture` anchors. Nav: "Matchday Control" under Match day.
* Tests: `tests/matchday-control.test.ts` (in `npm run test:admin`).

### Preserved

No database migration, no new RPC, no new table, no new background job. All
writes go through the existing server actions / RPCs, so access control
(`requireAdmin` / `assertAdmin` / RLS) and audit trails are unchanged. Live
scoring, operator console, realtime, notifications, standings, statistics,
news, SEO and sitemap untouched. The control centre adds one fixtures read
and one existing readiness RPC per page view.

## Phase 2a — result entry & shirt swaps (Dec 2026) ✅

* **Enter result** card on `/admin/matches/[id]#result` (scheduled fixtures
  with no events): *Played (scorers later)* records each goal as an event
  without a player at the end of the 2nd half, so the score stays
  event-derived and the goals appear under "goals without a scorer" for
  naming; *Walkover* sets the awarded score with no events. Note required,
  confirmation tick, audited (`ADMIN_RESULT_ENTERED` / `ADMIN_WALKOVER`),
  standings recomputed, normal full-time notification. RPC
  `admin_record_result` (migration `20261223090000_admin_record_result.sql`).
* Matchday checklist shows "Result not entered" for past fixtures; dashboard
  "Past fixtures without a result" links straight to the form.
* **Swap shirt numbers** in the squad editor: one audited step
  (`admin_swap_shirts`), no temporary number.
* Migration is additive only (two new admin functions; no table or data
  changes). Both refuse non-admins, not executable by `anon`.

## Phase 6 — official publisher, video uploads, News | Media (done)

* News | Media switch on both pages, publisher page, "Create post" composer for
  administrators, direct video uploads. See `docs/MEDIA.md`.
* Migration `20261226090000_official_publisher.sql` is additive (new columns,
  one private bucket, new and extended functions).

## Phase 2 — remaining recommendations

2. **Bulk fixture creation** — paste a fixture list (like squad paste) and
   create a round in one go.
4. **Duplicate-player detection** — warn on similar names in the same squad
   before registering.
5. **Recent teams & competitions** — remember the last ones used in fixture,
   squad and news forms.
6. **Operator handover from the control centre** — show operator presence /
   last heartbeat and allow switching control.
7. **Standings check** — flag competitions whose table differs from a fresh
   recompute.
8. **Static news → CMS** — move stories from `src/lib/news/stories.ts` to
   `news_posts` so publishing doesn't need a deploy.
9. **Admin PWA shortcuts** — home-screen shortcut straight to Matchday Control.

## Scores-app interface (28 Dec 2026)

- **Floating bottom bar** (phones/tablets): Home, Matches, Favourites, News, Leagues. Live moved inside Matches (badge on the tab, "Live" button on the page, red pill in the header). `BOTTOM_NAV` in `navigation.ts`; anything that must clear the bar uses `--bottom-nav-space`.
- **/matches**: all games of one day, with a day strip (`?date=`, noindex; the plain page is canonical). With no games today it also shows the next match day.
- **/favourites** (noindex): Games, Teams, Players. Ids are kept in the browser only; `/api/favourites` returns public details and is never cached.
- **Line-ups**: shirts in team colours (`KitShirt`, the one place to swap in photos later), goalkeeper in a contrasting drawing colour, substitutions per team with "Out: …".
- **Match page**: dark scoreboard lit in both teams' colours (`glow()` keeps text readable for any colour); on phones it collapses into a mini scoreboard that covers the app header exactly, so nothing shifts.
- Not shown because the data does not exist: player ratings, player photos, coaches.

### Home page and speed (28 Dec 2026, later)

- Home, Favourites, Leagues and `/api/teams-data` are ready-made pages (`force-static`, rebuilt in the background at most every 30–60 s, at once after an admin change). `FreshPage` swaps in the new copy when the one served was old; live scores still arrive through `LiveScoresProvider`, which now asks again until the page shows the right live set.
- My Teams data (90 KB) is fetched only by people with teams or with the picker open. Lists send `slimMatch()` copies, not whole competitions.
- The realtime code waits until the page has loaded when nothing is in play. The home news photo loads lazily.
- `glass` / `glass-lens` utilities: the floating bar. Solid without blur support or with "reduce transparency".
