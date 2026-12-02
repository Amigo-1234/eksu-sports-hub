-- Competition team applications: existing or new team, squad limits, jersey
-- numbers, rules acceptance, private review, transaction-safe approval.
-- Synthetic data only: TEST names, TST matric numbers, 0800000000x phones.
begin;
\ir helpers.inc
select no_plan();

create temp table u as select tests.make_user('admin25@test.local', array['ADMIN']) as admin, tests.make_user('op25@test.local', array['OPERATOR']) as op;
grant select on u to anon, authenticated, service_role;
grant usage on schema tests to service_role;
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['comp', 'win', 'rules1', 'rules2', 'a1', 'a2', 'a3', 'a4', 'a5', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'a6', 'p11', 'p12']);
grant select on ids to anon, authenticated, service_role;
create or replace function tests.id(k text) returns uuid language sql stable as $$ select id from ids where ids.k = id.k $$;
create or replace function tests.fac(n int) returns uuid language sql immutable as $$ select ('40000000-0000-4000-8000-00000000000' || n)::uuid $$;
create or replace function tests.t(n int) returns uuid language sql immutable as $$ select ('70000000-0000-4000-8000-00000000000' || n)::uuid $$;
create or replace function tests.pl(p_id uuid, p_name text, p_matric text, p_shirt int, p_captain boolean default false,
  p_fac uuid default '40000000-0000-4000-8000-000000000001') returns jsonb
language sql immutable as $$ select jsonb_build_object('id', p_id, 'full_name', p_name, 'matric_number', p_matric,
  'faculty_id', p_fac, 'department_name', 'TEST Department', 'shirt_number', p_shirt, 'position', 'ST', 'captain', p_captain) $$;
create or replace function tests.app(p_id uuid, p_team uuid, p_new jsonb, p_players jsonb, p_rules uuid default null, p_accept boolean default true) returns jsonb
language sql stable as $$ select jsonb_build_object('id', p_id, 'window_id', tests.id('win'), 'team_id', p_team, 'new_team', p_new,
  'rules_id', p_rules, 'accept_rules', p_accept,
  'submitter', jsonb_build_object('name', 'TEST Rep', 'phone', '08000000001', 'email', null), 'players', p_players) $$;
create or replace function tests.submit(p jsonb) returns jsonb language plpgsql as $$
begin perform set_config('role', 'service_role', true); return public.service_submit_team_application(p, null); end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- A draft TEST VC Cup with an application-mode window (min 2, max 4 players, new teams allowed, faculty teams only).
insert into public.competitions (id, sport_id, season_id, name, short_name, format, category, status)
select tests.id('comp'), sport_id, season_id, 'TEST VC Cup', 'TEST VC', 'KNOCKOUT', 'MEN', 'DRAFT'
from public.competitions where id = '60000000-0000-4000-8000-000000000001';
insert into public.competition_stages (competition_id, name, stage_order, has_table) values (tests.id('comp'), 'Knockout', 1, false);
insert into public.registration_windows (id, competition_id, season_id, slug, reference_code, title, opens_at, closes_at, status,
  application_mode, eligible_kinds, allow_new_teams, min_squad, max_squad)
select tests.id('win'), tests.id('comp'), season_id, 'test-vc-cup', 'TVC', 'TEST VC Cup registration', now() - interval '1 day', now() + interval '10 days', 'OPEN',
  true, '{FACULTY}', true, 2, 4 from public.competitions where id = tests.id('comp');

-- A TEST faculty with no team on the hub yet (new faculty teams apply for it).
insert into public.faculties (id, name, code) values (tests.fac(9), 'TEST Faculty of Nine', 'TF9');

-- Public portal: lists the window (draft competition, open window), no personal data.
select tests.login_anon();
select is((select x ->> 'phase' from jsonb_array_elements(public.public_registration_portal()) x where x ->> 'slug' = 'test-vc-cup'), 'open', 'portal lists the open window');
select is(public.public_team_application('test-vc-cup') -> 'rules', 'null'::jsonb, 'no rules yet: awaiting publication');
select ok((select bool_and(t ->> 'kind' = 'FACULTY') from jsonb_array_elements(public.public_team_application('test-vc-cup') -> 'teams') t), 'only eligible (faculty) teams listed');
select throws_ok($$ select public.service_submit_team_application('{}'::jsonb, null) $$, '42501', null, 'browsers cannot submit directly');
reset role;

-- Rules: published version must be accepted.
select tests.login((select admin from u));
insert into public.competition_rules (id, competition_id, version, body) values (tests.id('rules1'), tests.id('comp'), 1, 'TEST rules v1');
update public.competition_rules set status = 'PUBLISHED', published_at = now() where id = tests.id('rules1');
select throws_ok($$ update public.competition_rules set body = 'changed' where id = tests.id('rules1') $$, 'EK409', null, 'published rules are frozen');
reset role;
select tests.login((select op from u));
select is((select count(*)::int from public.competition_rules), 0, 'operators cannot read rule drafts');
reset role;

-- 1. Existing team (DEV Science): rules not accepted → refused; then accepted.
select throws_ok(format('select tests.submit(tests.app(%L, %L, null, %L, %L, false))', tests.id('a1'), tests.t(1),
  jsonb_build_array(tests.pl(tests.id('p1'), 'TEST One', 'TST/1', 31), tests.pl(tests.id('p2'), 'TEST Two', 'TST/2', 32)), tests.id('rules1')),
  'EK422', null, 'rules must be accepted');
select throws_ok(format('select tests.submit(tests.app(%L, %L, null, %L, %L))', tests.id('a1'), tests.t(1),
  jsonb_build_array(tests.pl(tests.id('p1'), 'TEST One', 'TST/1', 31)), tests.id('rules1')),
  'EK422', null, 'minimum squad size enforced');
select throws_ok(format('select tests.submit(tests.app(%L, %L, null, %L, %L))', tests.id('a1'), tests.t(1),
  jsonb_build_array(tests.pl(tests.id('p1'), 'TEST One', 'TST/1', 31), tests.pl(tests.id('p2'), 'TEST Two', 'TST/2', 31)), tests.id('rules1')),
  'EK409', null, 'duplicate jersey numbers refused');
select lives_ok(format('select tests.submit(tests.app(%L, %L, null, %L, %L))', tests.id('a1'), tests.t(1),
  jsonb_build_array(tests.pl(tests.id('p1'), 'TEST One', 'TST/1', 31, true), tests.pl(tests.id('p2'), 'TEST Two', 'TST/2', 32)), tests.id('rules1')),
  'existing team applies');
select is((select rules_id from public.registrations where id = tests.id('a1')), tests.id('rules1'), 'accepted rules version recorded');
select throws_ok(format('select tests.submit(tests.app(%L, %L, null, %L, %L))', tests.id('a2'), tests.t(1),
  jsonb_build_array(tests.pl(tests.id('p3'), 'TEST Three', 'TST/3', 33), tests.pl(tests.id('p4'), 'TEST Four', 'TST/4', 34)), tests.id('rules1')),
  'EK409', null, 'a team cannot apply twice');

select is((select status::text from public.registrations where id = tests.id('a1')), 'UNDER_REVIEW', 'a submitted application shows under review');
select is((select department_name from public.registration_players where id = tests.id('p1')), 'TEST Department', 'typed department kept');

-- Faculty teams: no second team for a faculty that has one; players from the faculty represented.
select throws_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a2'),
  jsonb_build_object('name', 'TEST Science Stars', 'kind', 'FACULTY', 'faculty_id', tests.fac(1)),
  jsonb_build_array(tests.pl(tests.id('p3'), 'TEST Three', 'TST/3', 3), tests.pl(tests.id('p4'), 'TEST Four', 'TST/4', 4)), tests.id('rules1')),
  'EK409', null, 'a faculty with a team applies as that team');
select throws_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a2'),
  jsonb_build_object('name', 'TEST Lions', 'kind', 'FACULTY', 'faculty_id', tests.fac(9)),
  jsonb_build_array(tests.pl(tests.id('p3'), 'TEST Three', 'TST/3', 3), tests.pl(tests.id('p4'), 'TEST Four', 'TST/4', 4, false, tests.fac(9))), tests.id('rules1')),
  'EK422', null, 'players must study in the faculty represented');

-- 2. New team; duplicate name with an existing team refused; same matric on two applications refused.
select throws_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a2'),
  jsonb_build_object('name', 'dev science', 'kind', 'FACULTY', 'faculty_id', tests.fac(1)),
  jsonb_build_array(tests.pl(tests.id('p3'), 'TEST Three', 'TST/3', 3, false, tests.fac(9)), tests.pl(tests.id('p4'), 'TEST Four', 'TST/4', 4, false, tests.fac(9))), tests.id('rules1')),
  'EK409', null, 'new team cannot impersonate an existing team');
select throws_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a2'),
  jsonb_build_object('name', 'TEST Lions', 'kind', 'DEPARTMENT', 'faculty_id', tests.fac(1)),
  jsonb_build_array(tests.pl(tests.id('p3'), 'TEST Three', 'TST/3', 3, false, tests.fac(9)), tests.pl(tests.id('p4'), 'TEST Four', 'TST/4', 4, false, tests.fac(9))), tests.id('rules1')),
  'EK422', null, 'ineligible team kind refused');
select throws_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a2'),
  jsonb_build_object('name', 'TEST Lions', 'kind', 'FACULTY', 'faculty_id', tests.fac(9)),
  jsonb_build_array(tests.pl(tests.id('p3'), 'TEST One again', 'tst / 1', 3, false, tests.fac(9)), tests.pl(tests.id('p4'), 'TEST Four', 'TST/4', 4, false, tests.fac(9))), tests.id('rules1')),
  'EK409', null, 'a student already on another application is refused');
select lives_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a2'),
  jsonb_build_object('name', 'TEST Lions', 'kind', 'FACULTY', 'faculty_id', tests.fac(9), 'manager', 'TEST Coach'),
  jsonb_build_array(tests.pl(tests.id('p3'), 'TEST Three', 'TST/3', 3, false, tests.fac(9)), tests.pl(tests.id('p4'), 'TEST Four', 'TST/4', 4, false, tests.fac(9))), tests.id('rules1')),
  'new team applies (pending)');
select lives_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a5'),
  jsonb_build_object('name', 'TEST Tigers', 'kind', 'FACULTY', 'faculty_id', tests.fac(9)),
  jsonb_build_array(tests.pl(tests.id('p9'), 'TEST Nine', 'TST/9', 9, false, tests.fac(9)), tests.pl(tests.id('p10'), 'TEST Ten', 'TST/10', 10, false, tests.fac(9))),
  tests.id('rules1')), 'second application from the same faculty is accepted for review');
select is((select count(*)::int from public.teams where name = 'TEST Lions'), 0, 'a pending new team is not published');
select tests.login_anon();
select ok(not exists (select 1 from jsonb_array_elements(public.public_team_application('test-vc-cup') -> 'teams') t where t ->> 'name' = 'TEST Lions'),
  'pending team is not listed publicly');
reset role;

-- 3. Status lookup: reference + phone; nothing personal.
select is(public.service_registration_status((select reference from public.registrations where id = tests.id('a2')), '08000000001', null) ->> 'team',
  'TEST Lions', 'status shows the proposed team');
select is(public.service_registration_status((select reference from public.registrations where id = tests.id('a2')), '08099999999', null), null,
  'wrong phone: nothing revealed');
select ok(public.service_registration_status((select reference from public.registrations where id = tests.id('a2')), '08000000001', null)::text !~ 'TST/',
  'no matric numbers in the status');

-- 4. Admin: request changes (reason shown to the applicant), then approve both.
select tests.login((select op from u));
select throws_ok(format('select public.admin_approve_registration(%L)', tests.id('a1')), 'EK403', null, 'only admins approve');
reset role;
select tests.login((select admin from u));
select public.admin_review_registration(tests.id('a2'), 'NEEDS_CORRECTION', 'Add the team manager phone', null);
reset role;
select is(public.service_registration_status((select reference from public.registrations where id = tests.id('a2')), '08000000001', null) ->> 'changes_requested',
  'Add the team manager phone', 'requested changes are shown');
select tests.login((select admin from u));
select is((public.admin_approve_registration(tests.id('a1')) ->> 'players_added')::int, 2, 'existing team approved: 2 players added to its squad');
select throws_ok(format('select public.admin_approve_registration(%L)', tests.id('a1')), 'EK409', null, 'approving twice is refused');
select is((public.admin_approve_registration(tests.id('a2'), null, 'Checked') ->> 'team_created')::boolean, true, 'new team created on approval');
reset role;
select is((select count(*)::int from public.teams where name = 'TEST Lions'), 1, 'exactly one new team');
select is((select count(*)::int from public.competition_entries where competition_id = tests.id('comp')), 2, 'both teams entered in the competition');
select is((select count(*)::int from public.matches where competition_id = tests.id('comp')), 0, 'no fixtures created');
select is((select count(*)::int from public.player_identities where student_id_key in ('TST/1', 'TST/2', 'TST/3', 'TST/4')), 4, 'one player per student');
select is((select shirt_number from public.squad_players sp join public.player_identities pi on pi.player_id = sp.player_id
  where pi.student_id_key = 'TST/1'), 31::smallint, 'jersey number kept');
select ok((select is_captain from public.squad_players sp join public.player_identities pi on pi.player_id = sp.player_id
  where pi.student_id_key = 'TST/1') is not null, 'captain flag stored');
select is((select status::text from public.registrations where id = tests.id('a2')), 'APPROVED', 'status approved');

-- 5. Rejection stays private; a rejected student can apply again.
select lives_ok(format('select tests.submit(tests.app(%L, %L, null, %L, %L))', tests.id('a3'), tests.t(3),
  jsonb_build_array(tests.pl(tests.id('p5'), 'TEST Five', 'TST/5', 40, false, tests.fac(3)), tests.pl(tests.id('p6'), 'TEST Six', 'TST/6', 41, false, tests.fac(3))), tests.id('rules1')), 'third application');
select tests.login((select admin from u));
select public.admin_review_registration(tests.id('a3'), 'REJECTED', 'TEST private reason', null);
reset role;
select is(public.service_registration_status((select reference from public.registrations where id = tests.id('a3')), '08000000001', null) ->> 'changes_requested',
  null, 'rejection reason is not shown publicly');

-- 6. Approval with a jersey clash in an existing squad is refused, nothing half-done.
select lives_ok(format('select tests.submit(tests.app(%L, %L, null, %L, %L))', tests.id('a4'), tests.t(2),
  jsonb_build_array(tests.pl(tests.id('p7'), 'TEST Seven', 'TST/7', 5, false, tests.fac(2)), tests.pl(tests.id('p8'), 'TEST Eight', 'TST/8', 50, false, tests.fac(2))), tests.id('rules1')), 'fourth application');
select tests.login((select admin from u));
select throws_ok(format('select public.admin_approve_registration(%L)', tests.id('a4')), 'EK409', null, 'jersey clash with the existing squad refused');
reset role;
select is((select count(*)::int from public.player_identities where student_id_key in ('TST/7', 'TST/8')), 0, 'refused approval leaves no players behind');
select is((select status::text from public.registrations where id = tests.id('a4')), 'UNDER_REVIEW', 'still awaiting review');

-- 7. Settings validation.
select tests.login((select admin from u));
select throws_ok(format('select public.admin_set_window_application(%L, %L)', tests.id('win'), '{"min_squad": 10, "max_squad": 5}'),
  'EK422', null, 'minimum above maximum refused');
select is((public.admin_window_application(tests.id('win')) ->> 'application_mode')::boolean, true, 'admin reads application settings');
select ok(jsonb_array_length(public.admin_window_application(tests.id('win')) -> 'rules') >= 1, 'admin sees rule versions');
select is(jsonb_array_length(public.admin_approved_applications(tests.id('win'))), 2, 'two approved teams in the export');
select ok(public.admin_approved_applications(tests.id('win'))::text !~ 'TST/', 'export has no matric numbers');
select tests.login((select op from u));
select throws_ok(format('select public.admin_window_application(%L)', tests.id('win')), 'EK403', null, 'non-admins cannot read settings');
select throws_ok(format('select public.admin_approved_applications(%L)', tests.id('win')), 'EK403', null, 'non-admins cannot export');
reset role;

-- 8. Two applications for one faculty: flagged; limit enforced on approval once set.

select tests.login((select admin from u));
select is(jsonb_array_length(public.admin_registration_detail(tests.id('a5')) -> 'faculty_conflicts'), 1, 'duplicate faculty application flagged');
select is(public.admin_registration_detail(tests.id('a5')) -> 'faculty' ->> 'name', 'TEST Faculty of Nine', 'application faculty shown');
select public.admin_set_window_application(tests.id('win'), '{"max_entries_per_faculty": 1}');
select throws_ok(format('select public.admin_approve_registration(%L)', tests.id('a5')), 'EK409', null, 'entries-per-faculty limit enforced');
reset role;

-- 9. A faculty not on the list can be typed (new faculty team); a listed faculty cannot be typed.
select throws_ok(format('select tests.submit(tests.app(%L, null, %L, %L))', tests.id('a6'),
  jsonb_build_object('name', 'TEST Typists', 'kind', 'FACULTY', 'faculty_name', 'TEST Faculty of Nine'),
  jsonb_build_array(tests.pl(tests.id('p11'), 'TEST Eleven', 'TST/11', 11), tests.pl(tests.id('p12'), 'TEST Twelve', 'TST/12', 12))),
  'EK409', null, 'a listed faculty cannot be typed');
select lives_ok(format('select tests.submit(tests.app(%L, null, %L, %L, %L))', tests.id('a6'),
  jsonb_build_object('name', 'TEST Typists', 'kind', 'FACULTY', 'faculty_name', 'TEST Faculty of Typing'),
  jsonb_build_array(tests.pl(tests.id('p11'), 'TEST Eleven', 'TST/11', 11), tests.pl(tests.id('p12'), 'TEST Twelve', 'TST/12', 12)), tests.id('rules1')),
  'a typed faculty applies');
select is((select faculty_name from public.registration_players where id = tests.id('p11')), 'TEST Faculty of Typing', 'players recorded under the typed faculty');
select is((select count(*)::int from public.faculties where name = 'TEST Faculty of Typing'), 0, 'no faculty is created by an applicant');
select tests.login((select admin from u));
select is(public.admin_registration_detail(tests.id('a6')) -> 'faculty' ->> 'name', 'TEST Faculty of Typing', 'admin sees the typed faculty');
select is(public.admin_registration_detail(tests.id('a6')) -> 'players' -> 0 -> 'faculty' ->> 'name', 'TEST Faculty of Typing', 'admin sees players under it');
reset role;

select * from finish();
rollback;
