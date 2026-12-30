# Admin dashboard (`/admin`)

Real, Supabase-backed administration for EKSU Sports Hub. Sign in at
`/admin/login`. Only accounts with the **ADMIN** role (and not deactivated)
can use it; everyone else sees `/admin/unauthorized`.

## The workspace (redesigned 30 December 2026)

Why it looks the way it does, and before/after figures: [ADMIN-REDESIGN.md](ADMIN-REDESIGN.md).

**Finding things**

| What | How |
| --- | --- |
| Menu | Seven groups (`NAV` in `src/components/admin/nav.ts`). Groups fold; the menu shrinks to icons. The choice is kept in the `admin_nav` cookie (layout only, no personal data) |
| Tabs under a page title | Jobs of one area: Fixtures (missing results, missing scorers, needs attention, postpone & reschedule, round-up graphic), Players (photos, past screening), Registrations, Media, Fan Zone |
| Search | Players, teams, fixtures ("Law v Science"), competitions, news, published media, and every page. Records come from `/admin/api/search` (ADMIN only, never cached). Student numbers are never searched or shown |
| Create | New fixture, player, team, competition, story or media post, from any page |
| Bell | What needs attention, read when a page opens, at most once a minute. No timer runs in the background |

**Shortcuts:** Ctrl or Cmd + K search · `/` search · `c` Create · Ctrl or Cmd + B
shrink the menu. None of them changes a record, and single keys do nothing while typing.

**Adding a page:** add it to `NAV` or a tab list in `nav.ts`. `tests/admin-workspace.test.ts`
fails if a page cannot be reached or a link goes nowhere.

**Building blocks** (`src/components/admin`)

| Component | Use |
| --- | --- |
| `ui.tsx`, `Field.tsx` | Page title, card, badge, table, buttons, labelled fields with a required mark |
| `Tabs` | Links between pages of one area |
| `Sections` | One record split into sections. A link to any id inside opens its section, so old links (`#result`, `#events`, `#operators`) still work |
| `FilterForm`, `ListTools` | Filter bar, active filters, page links. Filters live in the address |
| `SearchSelect` | A select you can type into, for long lists |
| `ActionForm` | Runs a server action. `guard` warns before losing unsaved text |
| `ConfirmAction` | Confirmation for anything destructive |

The look is `.admin-theme` in `src/app/globals.css`: navy, neutral greys, gold only for
"you are here". `.site-colours` brings back the public colours for reader previews.
`AdminNav.tsx` was replaced by `Sidebar.tsx`.

**Audit wording:** `src/lib/admin/audit-words.ts` turns codes into sentences. The stored
records are unchanged and the code is still shown beside the sentence.

**Several matches, one operator** (Operator assignments): runs the same
`admin_assign_operators` function once per ticked match, only for scheduled matches
without a primary operator, up to 40 at a time.

**Limits:** drafts and submitted media are not in search (row security shows only
published items there; use Media Centre). Lists sort by date or name only.

## Access control — three layers

| Layer | Where | What it does |
| --- | --- | --- |
| Session | `src/proxy.ts` | Refreshes the Supabase cookie for `/admin`, `/op`, `/auth`; signed-out visitors go to `/admin/login?next=…`. |
| Server | `src/lib/admin/permissions.ts` | `requireAdmin()` runs in the layout, **every page and every data loader** (layouts are not re-rendered on client navigation). `assertAdmin()` runs at the start of **every server action** (they are reachable by direct POST). Roles are read from Postgres for the JWT-verified user — never from the client. |
| Database | migration `20260929000800_admin.sql` | RLS write policies on reference tables require `private.has_role('ADMIN')`; every `admin_*` RPC calls `private.require_admin()` (SECURITY DEFINER, `search_path = ''`). Deactivated staff fail `has_role` for every role. |

## Routes

| Route | Purpose |
| --- | --- |
| `/admin` | Dashboard: four counts, **Needs my attention** (past fixtures without a result, kick-off within 3 h and not ready, matches without an operator, line-ups to prepare per side, venue TBC, goals without a scorer, results without a match report, news drafts, competition setup / squads), live now, today's and the next fixtures with what is missing, recent changes. Every item links to the exact fix page |
| `/admin/matchday` | **Matchday Control Centre**: search/pick a match (live, today, next 7 days, last 2 days) → checklist (fixture & venue, operator, line-ups, officials, homepage countdown, ready-for-kick-off verdict, live, verify result, match report) with inline operator assignment, line-up shortcuts and report draft. `?m=<match id>` selects a match. Logic: `src/lib/admin/matchday.ts` (pure, tested) |
| `/admin/live` | Live monitor (score, minute, period, venue, operator in control, last event, last activity; auto-refresh 15 s) |
| `/admin/matches` · `/new` · `/[id]` | Fixture list with filters (date, competition, status, team, venue, operator assignment); create (`/new?from=<match id>` duplicates competition, stage, group, round, venue and kick-off); match management & inspection |
| `/admin/assignments` | Fast PRIMARY/BACKUP assignment for upcoming and live fixtures, operator load |
| `/admin/standings` | Read-only tables per competition / group, recompute button |
| `/admin/competitions` · `/new` · `/[id]` | Competitions, status (draft/active/archived), rules, stages, groups, entries |
| `/admin/teams` · `/new` · `/[id]` | Teams (search, slug, colours, faculty/department, activate/deactivate) and squads |
| `/admin/players` · `/new` · `/[id]` | Player list (50 a page; no student numbers in the list) and Add player → detail: screening decisions + history, squad memberships, line-up appearances, eligibility |
| `/admin/screening` | Past screening decisions, a tab of Players (screening is switched off): queue (PENDING / CLEARED / REJECTED / SUSPENDED) with filters: team, season, competition, faculty, department, name, student number. CLEAR / REJECT / SUSPEND / RETURN TO PENDING, each confirmed; REJECT and SUSPEND need a reason |
| `/admin/squads` | Team → season → squad: add CLEARED players only (players already representing a team in a shared competition are shown and blocked), shirt/position/captain, deactivate with reason (history kept), ineligible members flagged. Competition settings hold the "players may represent more than one entered team" rule (off by default) |
| `/admin/matches/[id]/lineup/[home\|away]` | Line-up builder: formation, starting XI by position, substitutes, captain → save draft → confirm (public). After kick-off: ADMIN correction with an audited reason. The match page also holds the audited emergency kick-off override |
| `/admin/seasons`, `/admin/faculties`, `/admin/venues` | Reference data |
| `/admin/media` · `/[id]` · `/reps` | **Media Centre** editorial inbox (status tabs), review page (preview, rights/consent checks, edit, approve / request changes / reject / publish / unpublish / remove / create news draft, history) and media representatives (invite, assign/remove teams, suspend, revoke). See `docs/MEDIA.md` |
| `/media-desk` · `/new` · `/[id]` | Team media representatives' desk (role MEDIA; admins too): submit photos, YouTube videos, story notes; status and feedback |
| `/admin/staff` · `/[id]` | Staff accounts, roles, activation, invite / password links, assignments |
| `/admin/audit` | Read-only audit viewer with filters and before/after diffs |
| `/admin/settings` | Current season and system status (only settings that exist) |
| `/auth/confirm`, `/auth/set-password` | One-time invite / reset link landing and password choice |

## Architecture

```
UI (src/app/admin, src/components/admin)
  → src/lib/admin/data/*      server-only reads (requireAdmin + RLS)
  → src/lib/admin/actions/*   "use server" mutations (assertAdmin + validation → RLS writes or admin_* RPCs)
  → Supabase (Postgres RLS, SECURITY DEFINER RPCs, audit triggers)
src/lib/admin/authAdmin.ts    the only code that reads SUPABASE_SECRET_KEY (server-only)
src/lib/admin/permissions.ts  requireAdmin / assertAdmin
src/lib/admin/types.ts, errors.ts, time.ts, clock.ts
```

* Reference data (seasons, faculties, departments, venues, competitions,
  stages, groups, entries, teams, players, squads) is written with plain
  inserts/updates **allowed by ADMIN-only RLS policies** and audited by the
  `audit_admin_change` trigger (`ADMIN_INSERT/UPDATE/DELETE`).
* Anything touching match state goes through RPCs: `admin_create_match`,
  `admin_update_fixture` (scheduled only; never score/clock/seq),
  `admin_set_match_outcome` (POSTPONED / CANCELLED / ABANDONED with reason),
  `admin_reschedule_match`, `admin_assign_operators`, `admin_clear_assignments`,
  `admin_void_event`, `admin_add_event`, plus `admin_grant_role`,
  `admin_revoke_role`, `admin_record_result` (walkover / result without live
  scoring, scheduled fixtures with no events), `admin_swap_shirts`, `admin_set_staff_active`, `admin_list_staff`,
  `admin_match_detail`, `admin_live_matches`, `admin_set_current_season`.
* Corrections are event-based: the score is always re-derived from events;
  a correction after full-time recomputes standings.
* Deletion is only offered where nothing cascades away with the row, and a
  trigger refuses it while dependencies exist. Seasons and competitions are
  archived, teams deactivated — never deleted.
* Times are entered and shown in campus time (WAT, UTC+1); stored as `timestamptz`.

## Staff accounts (no passwords handled by admins)

"Add staff member" calls Supabase Auth `admin.generateLink({ type: "invite" })`
on the server, grants the role through `admin_grant_role` (as the signed-in
admin, so it is re-checked and audited) and shows a **one-time link** to pass
on privately. The person opens it, presses *Continue* (the token is verified
on POST, so link scanners cannot consume it) and chooses their own password.
Password resets work the same way (`type: "recovery"`). Nothing secret is
stored in our tables; the link is not stored or shown again.

Deactivating staff sets `profiles.deactivated_at` (every role stops working at
once, and they are removed from control of live matches) and bans sign-in at
the auth service.

Requires the server-only env var `SUPABASE_SECRET_KEY`. Without it the rest of
the dashboard works and the invite form explains what is missing.

## First administrator

There is no sign-up. The very first ADMIN has to be bootstrapped once, by the
project owner, without sharing any password:

0. The hosted database needs its reference rows first: run
   `supabase/reference.sql` (roles, football, event types; idempotent).
1. Supabase Dashboard → Authentication → Users → **Invite user** (their email).
2. SQL editor: grant the role (replace the email):
   ```sql
   insert into public.user_roles (user_id, role_id)
   select u.id, r.id from auth.users u, public.roles r
   where u.email = 'first.admin@example.com' and r.code = 'ADMIN';
   ```
3. They accept the invite email and set a password (Site URL must point at the
   deployment), then sign in at `/admin/login`.

Everyone after that is invited from `/admin/staff`.

## Not built (by design)

Extra time / penalty shoot-out recording (the flags are stored as competition
rules only), public accounts.

## Tests

* `npx supabase test db` — `supabase/tests/03_admin.test.sql` (88 checks: access
  denial for anon/operators/non-staff, seasons, delete guards, teams/slugs,
  squads, fixture validation, assignments and the one-primary constraint,
  void/add corrections with score + standings recompute, outcomes, abandon,
  roles, deactivation, audit immutability).
* `npm run test:backend` — API-level refusal for anon/operators, admin RPCs.
* `npm run test:admin` — WAT conversion, error mapping, matchday checklist, dashboard task rules, and the workspace (menu, breadcrumbs, search text, old links, audit wording).
