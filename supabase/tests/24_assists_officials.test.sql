-- Assists (named later, same event, leaderboard) and match officials.
begin;
\ir helpers.inc
select no_plan();
set constraints all immediate;

create temp table u as select tests.make_user('op24@test.local', array['OPERATOR']) as op, tests.make_user('admin24@test.local', array['ADMIN']) as admin;
grant select on u to anon, authenticated;
insert into public.operator_assignments (match_id, user_id, role) select tests.m1(), op, 'PRIMARY' from u;
create or replace function tests.op(p_sql text) returns void language plpgsql as $$
begin perform tests.login((select op from u)); execute p_sql; reset role; end $$;
grant execute on all functions in schema tests to anon, authenticated;

select tests.op($$ select public.start_match(tests.m1(), gen_random_uuid()) $$);
create temp table g as select gen_random_uuid() as id, gen_random_uuid() as pen;
grant select on g to anon, authenticated;
select tests.op(format('select public.record_event(%L, %L, %L, %L, 5, 0, %L)', tests.m1(), (select id from g), 'GOAL', tests.home(), tests.player(tests.home(), 9)));
select tests.op(format('select public.record_event(%L, %L, %L, %L, 9, 0, %L)', tests.m1(), (select pen from g), 'PENALTY_GOAL', tests.home(), tests.player(tests.home(), 10)));
create temp table before as select (select count(*) from public.notification_outbox) n, (select count(*) from public.match_events where match_id = tests.m1()) e;
grant select on before to anon, authenticated;

select tests.op(format('select public.assign_event_assist(%L, gen_random_uuid(), %L, %L)', tests.m1(), (select id from g), tests.player(tests.home(), 7)));
select is((select related_player_id from public.match_events where id = (select id from g)), tests.player(tests.home(), 7), 'assist named on the same goal');
select is((select count(*) from public.match_events where match_id = tests.m1()), (select e from before), 'no new event');
select is((select count(*) from public.notification_outbox), (select n from before), 'no new notification');
select tests.login((select op from u));
select throws_ok(format('select public.assign_event_assist(%L, gen_random_uuid(), %L, %L)', tests.m1(), (select id from g), tests.player(tests.home(), 9)),
  'EK422', null, 'scorer cannot assist their own goal');
select throws_ok(format('select public.assign_event_assist(%L, gen_random_uuid(), %L, %L)', tests.m1(), (select pen from g), tests.player(tests.home(), 7)),
  'EK422', null, 'no assists on penalties');
select throws_ok(format('select public.assign_event_player(%L, gen_random_uuid(), %L, %L)', tests.m1(), (select id from g), tests.player(tests.home(), 7)),
  'EK422', null, 'the assister cannot also be made the scorer');
reset role;
select tests.login_anon();
select ok(exists (select 1 from public.public_top_assists((select competition_id from public.matches where id = tests.m1())) where team_id = tests.home() and assists = 1), 'assist leaderboard');
reset role;

-- Officials
select tests.login((select op from u));
select throws_ok(format('select public.admin_set_officials(%L, %L)', tests.m1(), '[{"role":"REFEREE","name":"Mr Ade"}]'), 'EK403', null, 'operators cannot set officials');
reset role;
select tests.login((select admin from u));
select is(jsonb_array_length(public.admin_set_officials(tests.m1(), '[{"role":"REFEREE","name":"  Mr   Ade "},{"role":"ASSISTANT_1","name":""}]')), 1, 'blank names dropped, spaces tidied');
select throws_ok(format('select public.admin_set_officials(%L, %L)', tests.m1(), '[{"role":"COACH","name":"X Y"}]'), 'EK422', null, 'unknown role refused');
reset role;
select tests.login_anon();
select is(public.public_match_feed(tests.m1()) -> 'match' -> 'officials' -> 0 ->> 'name', 'Mr Ade', 'officials are public on the match feed');
reset role;

select * from finish();
rollback;
