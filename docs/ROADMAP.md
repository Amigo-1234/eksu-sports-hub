# EKSU Sports Hub — development roadmap

Living document. Newest phase first. Production: Render (free plan, 512 MB),
Supabase. Deploys go out by pushing to `main`.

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
