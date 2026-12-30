# Admin redesign: audit and blueprint

Sections 1 to 5 were written on 30 December 2026, before any screen was changed; section 6 records the result. "Before" figures were
measured on a local copy with a pretend administrator, public match data and
invented private records, at 1366 × 768 (a common laptop). What was built, and how
to work with it, is in [ADMIN.md](ADMIN.md).

## 1. What was measured

| Page | Height in screens | Controls on the first screen |
|---|---|---|
| Dashboard | 3.2 | 19 |
| Fixtures | 4.2 | 24 |
| One match | 4.1 | 10 |
| Players | 17.1 | 11 |
| One player | 2.8 | 9 |
| Teams | 12.1 | 11 |
| Squads | 3.5 | 22 |
| One competition | 2.6 | 23 |
| Matchday Control | 1.8 | 17 |
| Media Centre | 1.9 | 18 |

## 2. The brief's questions

- **Why does it feel crowded?** Every page opens with a 30 px heading, a sentence and a
  row of 44 px buttons, then a filter form. On Fixtures only two matches were visible
  on the first screen.
- **Which tools are hard to find?** Those without a menu entry: missing results,
  missing scorers, records needing attention, postponing several matches, the round-up
  picture, player photos, media representatives. 10 of the 23 menu links were below
  the fold at 768 px.
- **Which records are hard to reach?** Players. The page loads the first 200 by name;
  there are 1,113. The other 913 could only be found by searching.
- **Where are there too many clicks?** Adding a player to a squad (find the team again
  in another page), returning from one match to a filtered list, anything on a match
  page below the first screen.
- **What is typed or chosen twice?** Team and season when moving from a team or player
  to registration or squads.
- **What is repeated?** Standings, fixtures and competition settings each ask for the
  competition again. "Create graphic" appears in several places on one match.
- **What is inconsistent?** News, media, players and announcements are lists; teams,
  staff and competitions are tables; each has its own filter layout.
- **What is missing?** Any search across the admin, a list of recent changes on the
  dashboard, page links in long lists, a warning before losing unsaved text.
- **What is good and stays?** The task list on the dashboard, the Matchday checklist,
  the results and scorers desks, squad paste, confirmation dialogs, and every
  permission check.

## 3. Inventory

Every page needs the ADMIN role. The check runs in the layout, in each data loader
(`adminDb`) and in each server action (`adminAction`), and again in Postgres.

| Route | Purpose | Reached before | Main problem | Decision |
|---|---|---|---|---|
| `/admin` | Overview and to-do list | Menu | 8 equal number cards push the work below the fold | Reorganise |
| `/admin/live` | Watch live matches | Menu | None | Keep |
| `/admin/matchday` | Prepare and close one match | Menu, dashboard | Tall list and checklist | Keep logic, tighten |
| `/admin/matches` | Find a fixture | Menu | 7 header buttons, 8 chips, 6 filters | Reorganise |
| `/admin/matches/new` | Add one fixture | Button | Not beside the other ways to add | One "Add fixture" menu |
| `/admin/matches/import` | Add from a message or poster | Button | Same | One "Add fixture" menu |
| `/admin/matches/results` | Enter missing results | Button | Hidden | Fixtures tab |
| `/admin/matches/scorers` | Name missing scorers | Button | Hidden | Fixtures tab |
| `/admin/matches/attention` | Gaps in records | Button | Hidden | Menu entry and tab |
| `/admin/matches/break` | Postpone several | Button | Hidden | Fixtures tab |
| `/admin/matches/round-up` | Results picture | Button | Hidden | Fixtures tab |
| `/admin/matches/[id]` | Everything about one match | Lists | 13 cards on one page | Sections |
| `/admin/matches/[id]/lineup/[side]` | Build a line-up | Match | None | Keep |
| `/admin/matches/[id]/content` | Pictures and captions | Match | None | Keep |
| `/admin/assignments` | Give matches operators | Menu | One match at a time | Keep, add several at once |
| `/admin/standings` | Read tables | Menu | Asks for the competition again | Keep, also inside a competition |
| `/admin/competitions`, `/new`, `/[id]`, `/[id]/graphics` | Set up competitions | Menu | Settings, teams and stages mixed on one page | Sections |
| `/admin/teams`, `/new`, `/[id]` | Team records | Menu | 147 teams on one page | Pages, sections |
| `/admin/registrations`, `/new`, `/[id]`, `/windows`, `/windows/[id]` | Team registration | Menu | None | Keep |
| `/admin/players`, `/[id]` | Player records | Menu | Form above the list; 200 of 1,113 shown | Own Add page, table with pages |
| `/admin/players/photos` | Photos and consent | Link on Players | Hidden | Players tab |
| `/admin/squads` | Season squads | Menu | Choose, then press a button | Keep, opens at once |
| `/admin/screening` | Past decisions | Not in the menu | Screening is switched off | Keep as history, Players tab |
| `/admin/seasons`, `/faculties`, `/venues` | Reference lists | Menu | Rarely used, high in the menu | Move to Management |
| `/admin/news`, `/new`, `/[id]`, `/[id]/preview` | Stories | Menu | No search or status filter; loads every full text | Table, status views |
| `/admin/media`, `/new`, `/[id]`, `/reps` | Media posts | Menu | 10 filter pills | Fewer views, table |
| `/admin/announcements`, `/[id]` | Announcement cards | Menu | None | Keep |
| `/admin/staff`, `/[id]` | Accounts and roles | Menu | None | Keep, add search |
| `/admin/applications`, `/[id]` | Operator applications | Menu | None | Keep |
| `/admin/fan-zone`, `/league`, `/visitors`, `/seo` | Supporter tools | Menu | Mixed with staff records | Own group |
| `/admin/audit` | Every change | Menu | Codes such as `ADMIN_UPDATE` | Plain wording, codes kept |
| `/admin/settings` | System state | Menu | None | Keep |

## 4. Direction

A desktop workspace: quiet, dense enough to see 10 or more rows, and the same on
every page. Deep navy for the shell and actions; EKSU gold only marks where you are.
White surfaces, thin dividers, almost no shadow. The public site and the operator
console keep their own look.

**Menu.** Overview · Match operations (Fixtures, Matchday Control, Live Monitor,
Needs attention, Operator assignments) · Competitions (Competitions, Standings,
Seasons) · Teams & players (Teams, Players, Squads, Registrations) · Content
(Newsroom, Media Centre, Announcement cards) · Supporters (Fan Zone, Visitors, Search
listings) · Management (Staff & roles, Operator applications, Faculties, Venues, Audit
log, Settings). Groups fold; the whole menu shrinks to icons.

**Toolbar.** Where you are, search (Ctrl or Cmd + K), Create, account and public site.

**Detail pages.** Named sections with the most useful one open first. Old links such
as `#result`, `#events` and `#operators` open the right section.

**Lists.** One filter bar, filters kept in the address, page links from the server.

## 5. Rules that do not change

No database change. No new way to write: every form uses the server action and
database function it used before. Scores still come only from events and the existing
result function. Screening, squad eligibility, line-up locks, publishing approval,
audit records and roles are untouched. No existing address is removed.

## 6. Result

Same local copy, same data, same 1366 × 768 window.

| Page | Height before | Height after |
|---|---|---|
| Dashboard | 3.2 | 1.9 |
| Fixtures | 4.2 | 1.6 |
| One match | 4.1 | 1.2 (first section) |
| Players | 17.1 (200 players) | 2.9 (50 a page, all 1,113 reachable) |
| One player | 2.8 | 1.0 (first section) |
| Teams | 12.1 (all 147) | 3.6 (50 a page) |
| Squads | 3.5 | 2.1 |
| One competition | 2.6 | 1.0 (first section) |
| Matchday Control | 1.8 | 1.5 |
| Media Centre | 1.9 | 1.6 |

**Steps**, counted from the dashboard in the old and new screens. A step is a click or
a choice; filling in form fields is not counted. No times were measured.

| Work | Before | After |
|---|---|---|
| A. Register a player, then open that team's squad | 4 | 2 |
| B. Open the next match's checklist | 1 | 1 |
| B. Give six matches the same operator | 13 | 4 |
| C. Open the missing results desk | 1 | 1 |
| C. Reach the events of an open match | Scroll | 1 |
| D. Start a news story | 2 | 1 |
| E. Read a competition's table | 3, on 3 pages | 3, on 2 pages |
| F. See what needs doing today | Scroll, 3.2 screens | Scroll, 1.9 screens |

Missing results was shortened on 31 December: one line per match, 20 at a time, with the
paste box folded. 12.3 screens became 2.0 with the same 58 matches.
