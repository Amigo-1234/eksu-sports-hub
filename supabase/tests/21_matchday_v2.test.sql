-- Matchday V2: screening switch, provisional players, naming the scorer
-- later (no duplicate goal/notification), operator match statistics.
begin;
\ir helpers.inc
select no_plan();
set constraints all immediate;

create temp table u as select
  tests.make_user('op21@test.local', array['OPERATOR']) as op,
  tests.make_user('admin21@test.local', array['ADMIN']) as admin;
grant select on u to anon, authenticated;
insert into public.operator_assignments (match_id, user_id, role)
select m, op, 'PRIMARY'::public.assignment_role from u, (values (tests.m1()), (tests.m2())) v(m);
create or replace function tests.op(p_sql text) returns void language plpgsql as $$
begin perform tests.login((select op from u)); execute p_sql; reset role; end $$;
create or replace function tests.adm(p_sql text) returns void language plpgsql as $$
begin perform tests.login((select admin from u)); execute p_sql; reset role; end $$;
create or replace function tests.season() returns uuid language sql stable security definer set search_path = '' as $$
  select c.season_id from public.matches m join public.competitions c on c.id = m.competition_id
  where m.id = (select id from tests.fixture where key = 'm1') $$;
grant execute on all functions in schema tests to anon, authenticated;

-- ── 1. Screening switch ────────────────────────────────────────────────────
select is(private.screening_required(), false, 'screening is not required by default');
-- An unscreened squad member is eligible now; an explicitly rejected one is not.
create temp table sp as select gen_random_uuid() as p9, gen_random_uuid() as p8;
grant select on sp to anon, authenticated;
insert into public.players (id, display_name) values ((select p9 from sp), 'Unscreened Nine'), ((select p8 from sp), 'Rejected Eight');
insert into public.squad_players (squad_id, player_id, shirt_number)
select s.id, x.p, x.n from public.squads s, (values ((select p9 from sp), 39), ((select p8 from sp), 38)) x(p, n)
where s.team_id = tests.home() and s.season_id = tests.season();
select is(private.match_eligibility(tests.m1(), tests.home(), (select p9 from sp)), 'CLEARED', 'unscreened player is eligible');
insert into public.player_screenings (player_id, team_id, season_id, status, reason, decided_at)
values ((select p8 from sp), tests.home(), tests.season(), 'REJECTED', 'Not a student', now());
create temp table p6 as select gen_random_uuid() as id;
grant select on p6 to anon, authenticated;
insert into public.players (id, display_name) values ((select id from p6), 'Rejected Six');
insert into public.player_screenings (player_id, team_id, season_id, status, reason, decided_at)
values ((select id from p6), tests.home(), tests.season(), 'REJECTED', 'Not a student', now());
select throws_ok(format($q$insert into public.squad_players (squad_id, player_id, shirt_number)
  select s.id, %L, 40 from public.squads s where s.team_id = %L and s.season_id = %L$q$, (select id from p6), tests.home(), tests.season()),
  'EK422', null, 'a rejected player cannot join the squad');
select is(private.match_eligibility(tests.m1(), tests.home(), (select p8 from sp)), 'REJECTED', 'a rejected player stays ineligible');
update private.app_settings set value = 'true' where key = 'screening_required';
select is(private.match_eligibility(tests.m1(), tests.home(), (select p9 from sp)), 'NOT_SCREENED', 'switch back on: screening required again');
update private.app_settings set value = 'false' where key = 'screening_required';
-- Admin squad editor offers a pending registration, never a rejected one.
create temp table p5 as select gen_random_uuid() as id;
grant select on p5 to anon, authenticated;
insert into public.players (id, display_name) values ((select id from p5), 'Pending Five');
insert into public.player_screenings (player_id, team_id, season_id, status) values ((select id from p5), tests.home(), tests.season(), 'PENDING');
select tests.login((select admin from u));
select ok(public.admin_squad(tests.home(), tests.season()) -> 'candidates' @> jsonb_build_array(jsonb_build_object('player_id', (select id from p5))),
  'pending registration can be added to the squad');
select ok(not (public.admin_squad(tests.home(), tests.season()) -> 'candidates' @> jsonb_build_array(jsonb_build_object('player_id', (select id from p6)))),
  'rejected registration is not offered');
reset role;

-- ── 2. Provisional players ─────────────────────────────────────────────────
-- A fresh match between the away team and a team with no squad at all.
create temp table nt as select gen_random_uuid() as team, gen_random_uuid() as match;
insert into public.teams (id, sport_id, name, short_name, code, kind, category, color_primary, color_secondary, slug)
select (select team from nt), sport_id, 'F8 Ballers FC', 'F8 BALLERS FC', 'F8B', 'OTHER', 'MEN', '#111111', '#FFFFFF', 'f8-ballers-test'
from public.teams where id = tests.home();
insert into public.competition_entries (competition_id, team_id)
select competition_id, (select team from nt) from public.matches where id = tests.m1();
insert into public.matches (id, competition_id, round_label, home_team_id, away_team_id, scheduled_at)
select (select match from nt), competition_id, 'Test', (select team from nt), tests.away(), now() from public.matches where id = tests.m1();
insert into public.operator_assignments (match_id, user_id, role) select (select match from nt), op, 'PRIMARY' from u;
grant select on nt to anon, authenticated;

select tests.login_anon();
select throws_ok($$ select public.prepare_placeholders((select match from nt), (select team from nt), 18) $$, '42501', null, 'anon cannot create placeholders');
reset role;
select tests.login((select op from u));
select is(public.prepare_placeholders((select match from nt), (select team from nt), 18), 18, 'operator in charge creates 18 provisional players');
select is(public.prepare_placeholders((select match from nt), (select team from nt), 18), 0, 'repeat call creates none (no duplicates)');
reset role;
select is((select string_agg(p.display_name, ',' order by sp.shirt_number) from public.squad_players sp
           join public.squads s on s.id = sp.squad_id join public.players p on p.id = sp.player_id
           where s.team_id = (select team from nt) and sp.shirt_number <= 3),
  'F8 Player 1,F8 Player 2,F8 Player 3', 'named from the team''s short name, numbered by shirt');
select ok((select bool_and(p.is_placeholder) from public.squad_players sp join public.squads s on s.id = sp.squad_id
           join public.players p on p.id = sp.player_id where s.team_id = (select team from nt)), 'all marked provisional');
select is(private.match_eligibility((select match from nt), (select team from nt), tests.player((select team from nt), 5)), 'CLEARED',
  'provisional players are eligible for the line-up');
update private.app_settings set value = 'true' where key = 'screening_required';
select is(private.match_eligibility((select match from nt), (select team from nt), tests.player((select team from nt), 5)), 'CLEARED',
  'even when screening is required again');
update private.app_settings set value = 'false' where key = 'screening_required';
select tests.login_anon();
select is((select count(*)::int from public.public_team_squad((select team from nt))), 0, 'public squad never lists provisional players');
select ok(not exists (select 1 from public.public_registered_teams() t where t = (select team from nt)), 'a team of placeholders is not "registered"');
reset role;
-- Same first word as the opponent: the full short name is used.
select is(private.placeholder_prefix(tests.home(), tests.home()),
  (select btrim(short_name) from public.teams where id = tests.home()), 'clashing prefixes fall back to the full short name');

-- ── 3. Goal now, scorer later ──────────────────────────────────────────────
select tests.op($$ select public.start_match(tests.m1(), gen_random_uuid()) $$);
create temp table g as select gen_random_uuid() as id;
grant select on g to anon, authenticated;
select tests.op(format('select public.record_event(%L, %L, %L, %L, 5, 0, null)', tests.m1(), (select id from g), 'GOAL', tests.home()));
select is((select home_score from public.matches where id = tests.m1()), 1::smallint, 'goal without a scorer counts immediately');
create temp table before as select seq, (select count(*) from public.notification_outbox) as outbox from public.matches where id = tests.m1();
grant select on before to anon, authenticated;
select tests.op(format('select public.assign_event_player(%L, gen_random_uuid(), %L, %L)', tests.m1(), (select id from g), tests.player(tests.home(), 9)));
select is((select player_id from public.match_events where id = (select id from g)), tests.player(tests.home(), 9), 'scorer assigned on the same event');
select is((select count(*)::int from public.match_events where match_id = tests.m1() and voided_at is null and type = 'GOAL'), 1, 'no second goal');
select is((select home_score from public.matches where id = tests.m1()), 1::smallint, 'score unchanged');
select is((select count(*) from public.notification_outbox), (select outbox from before), 'no new notification');
select ok((select revised_seq from public.match_events where id = (select id from g)) > (select seq from before), 'event marked revised');
select tests.login_anon();
select is((public.public_match_feed(tests.m1(), (select seq from before)) -> 'events' -> 0 ->> 'shirt_number')::int, 9,
  'incremental public feed re-sends the revised goal with its scorer');
reset role;
select ok(exists (select 1 from public.audit_log where action = 'EVENT_PLAYER_ASSIGNED' and entity_id = (select id from g)), 'audited');
-- Scorer must be in the line-up; cards cannot be re-assigned; clearing works.
select tests.login((select op from u));
select throws_ok(format('select public.assign_event_player(%L, gen_random_uuid(), %L, %L)', tests.m1(), (select id from g), tests.player(tests.away(), 9)),
  'EK422', null, 'a player from the other team is refused');
reset role;
select tests.op(format('select public.assign_event_player(%L, gen_random_uuid(), %L, null)', tests.m1(), (select id from g)));
select is((select player_id from public.match_events where id = (select id from g)), null, 'scorer can be cleared back to unknown');
create temp table y as select gen_random_uuid() as id;
grant select on y to anon, authenticated;
select tests.op(format('select public.record_event(%L, %L, %L, %L, 7, 0, %L)', tests.m1(), (select id from y), 'YELLOW_CARD', tests.home(), tests.player(tests.home(), 4)));
select tests.login((select op from u));
select throws_ok(format('select public.assign_event_player(%L, gen_random_uuid(), %L, %L)', tests.m1(), (select id from y), tests.player(tests.home(), 5)),
  'EK422', null, 'a card''s player is not changed this way');
-- Idempotent on the intent id.
create temp table i as select gen_random_uuid() as id;
grant select on i to anon, authenticated;
select lives_ok(format('select public.assign_event_player(%L, %L, %L, %L)', tests.m1(), (select id from i), (select id from g), tests.player(tests.home(), 7)), 'assign');
select lives_ok(format('select public.assign_event_player(%L, %L, %L, %L)', tests.m1(), (select id from i), (select id from g), tests.player(tests.home(), 7)), 'retry is a no-op');
reset role;
select tests.adm(format('select public.admin_assign_event_player(%L, %L, %L, %L)', tests.m1(), (select id from g), tests.player(tests.home(), 11), 'Referee report'));
select is((select player_id from public.match_events where id = (select id from g)), tests.player(tests.home(), 11), 'admin correction works');
select tests.login((select op from u));
select throws_ok(format('select public.admin_assign_event_player(%L, %L, %L, %L)', tests.m1(), (select id from g), tests.player(tests.home(), 9), 'x'),
  'EK403', null, 'operators cannot use the admin correction');
reset role;
-- Unknown scorers are not ranked.
create or replace function tests.comp() returns uuid language sql stable security definer set search_path = '' as $$
  select competition_id from public.matches where id = (select id from tests.fixture where key = 'm1') $$;
select ok(exists (select 1 from public.public_top_scorers(tests.comp()) where team_id = tests.home() and goals = 1), 'the named scorer is ranked');

-- ── 4. Statistics ──────────────────────────────────────────────────────────
select tests.login_anon();
select is(public.public_match_feed(tests.m1()) -> 'stats', 'null'::jsonb, 'no statistics recorded: unavailable (null), not zero');
reset role;
select tests.op(format('select public.record_stat(%L, gen_random_uuid(), %L, %L, 1)', tests.m1(), tests.home(), 'corners'));
select tests.op(format('select public.record_stat(%L, gen_random_uuid(), %L, %L, 1)', tests.m1(), tests.home(), 'corners'));
create temp table si as select gen_random_uuid() as id;
grant select on si to anon, authenticated;
select tests.op(format('select public.record_stat(%L, %L, %L, %L, 1)', tests.m1(), (select id from si), tests.away(), 'fouls'));
select tests.op(format('select public.record_stat(%L, %L, %L, %L, 1)', tests.m1(), (select id from si), tests.away(), 'fouls'));
select is((select corners from public.match_team_stats where match_id = tests.m1() and team_id = tests.home()), 2, 'two corners');
select is((select fouls from public.match_team_stats where match_id = tests.m1() and team_id = tests.away()), 1, 'retried intent counted once');
select is((select shots_on from public.match_team_stats where match_id = tests.m1() and team_id = tests.home()), null, 'untracked stays null');
select tests.op(format('select public.record_stat(%L, gen_random_uuid(), %L, %L, -1)', tests.m1(), tests.away(), 'offsides'));
select is((select offsides from public.match_team_stats where match_id = tests.m1() and team_id = tests.away()), 0, 'never below zero');
select tests.login((select op from u));
select throws_ok(format('select public.record_stat(%L, gen_random_uuid(), %L, %L, 1)', tests.m1(), tests.home(), 'possession'),
  'EK422', null, 'unknown statistic refused');
select throws_ok(format('select public.record_stat(%L, gen_random_uuid(), %L, %L, 5)', tests.m1(), tests.home(), 'corners'),
  'EK422', null, 'one at a time');
reset role;
select tests.login_anon();
select is((public.public_match_feed(tests.m1()) -> 'stats' -> 'teams' -> tests.home()::text ->> 'corners')::int, 2, 'public feed shows recorded stats');
select throws_ok($$ select * from public.match_team_stats $$, '42501', null, 'stats table is not directly readable');
reset role;

-- ── 5. Replacing a placeholder in one match ────────────────────────────────
-- Provisional players for the home team in m2, a goal by one, then an admin swaps in a real player.
select tests.adm(format('select public.prepare_placeholders(%L, %L, 2)', tests.m2(), tests.home()));
create temp table ph as select p.id from public.players p join public.squad_players sp on sp.player_id = p.id
  join public.squads s on s.id = sp.squad_id where s.team_id = tests.home() and p.is_placeholder order by sp.shirt_number limit 1;
grant select on ph to anon, authenticated;
select tests.op($$ select public.start_match(tests.m2(), gen_random_uuid()) $$);
create temp table g2 as select gen_random_uuid() as id;
grant select on g2 to anon, authenticated;
select tests.op(format('select public.record_event(%L, %L, %L, %L, 3, 0, null)', tests.m2(), (select id from g2), 'GOAL', tests.home()));
-- (The goal is attributed to the placeholder directly: it is not in m2's confirmed test line-up.)
update public.match_events set player_id = (select id from ph) where id = (select id from g2);
select tests.login((select admin from u));
select throws_ok(format('select public.admin_replace_placeholder(%L, %L, %L)', tests.m2(), (select id from ph), (select id from ph)),
  'EK422', null, 'cannot replace with another placeholder');
reset role;
create temp table real as select gen_random_uuid() as id;
grant select on real to anon, authenticated;
insert into public.players (id, display_name) values ((select id from real), 'Real Forty-One');
insert into public.squad_players (squad_id, player_id, shirt_number)
select s.id, (select id from real), 41 from public.squads s where s.team_id = tests.home() and s.season_id = tests.season();
select tests.login((select admin from u));
select lives_ok(format('select public.admin_replace_placeholder(%L, %L, %L, %L)', tests.m2(), (select id from ph), (select id from real), 'Identified'),
  'placeholder replaced by a real squad member');
reset role;
select is((select player_id from public.match_events where id = (select id from g2)), (select id from real), 'the goal now belongs to the real player');
select is((select count(*)::int from public.match_events where match_id = tests.m2() and type = 'GOAL' and voided_at is null), 1, 'still one goal');

select * from finish();
rollback;
