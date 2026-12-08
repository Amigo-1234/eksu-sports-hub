-- Prediction League V2: board (open matches, history, stats), streaks, void matches.
begin;
\ir helpers.inc
select no_plan();

create temp table dev (k text primary key, token text);
insert into dev (k, token) select k, public.service_audience_register(null) ->> 'token' from unnest(array['A', 'B', 'N']) k;
create or replace function tests.tok(p text) returns text language sql stable as $$ select token from dev where k = p $$;
select public.service_visitor_join(tests.tok('A'), 'Ada', null, 'qa');
select public.service_visitor_join(tests.tok('B'), 'Bayo', null, 'qa');
create or replace function tests.p(p_dev text, p_match uuid, h int, a int) returns jsonb language sql as $$
  select public.service_fan_games_act(tests.tok(p_dev), p_match, 'predict', jsonb_build_object('home', h, 'away', a)) $$;

update public.matches set scheduled_at = now() + interval '1 day' where id in (tests.m1(), tests.m2());

select tests.login_anon();
select throws_ok($$ select public.service_fan_predict_board(null, null) $$, '42501', null, 'anon cannot call the board');
reset role;

select is(public.service_fan_predict_board(null, null) -> 'stats', 'null'::jsonb, 'no stats without a device');
select ok(jsonb_array_length(public.service_fan_predict_board(null, null) -> 'open') >= 2, 'open matches listed');
select ok(public.service_fan_predict_board(null, null) ? 'server_now', 'server clock included');

select lives_ok($$ select tests.p('A', tests.m1(), 2, 0) $$, 'A predicts m1');
select lives_ok($$ select tests.p('A', tests.m2(), 1, 1) $$, 'A predicts m2');
select lives_ok($$ select tests.p('B', tests.m1(), 0, 1) $$, 'B predicts m1');
select is((select o -> 'mine' from jsonb_array_elements(public.service_fan_predict_board(tests.tok('A'), null) -> 'open') o
           where o ->> 'match_id' = tests.m1()::text), '{"home":2,"away":0}'::jsonb, 'board shows my pick');
select is((public.service_fan_predict_board(tests.tok('A'), null) -> 'stats' ->> 'upcoming')::int, 2, 'two upcoming');
select is(public.service_fan_predict_board(tests.tok('A'), null) ->> 'name', 'Ada', 'my name');

-- m1 full time 2-0: A exact. m2 postponed: void.
update public.matches set scheduled_at = now() - interval '2 hours', status = 'FT', home_score = 2, away_score = 0, finished_at = now() where id = tests.m1();
update public.matches set status = 'POSTPONED' where id = tests.m2();
select is((public.service_fan_predict_board(tests.tok('A'), null) -> 'stats') - 'rank' - 'participants',
  '{"points":3,"submitted":2,"upcoming":0,"settled":1,"correct":1,"exact":1,"streak":1}'::jsonb, 'A stats');
select is((public.service_fan_predict_board(tests.tok('A'), null) -> 'stats' ->> 'rank')::int, 1, 'A ranked first');
select is((public.service_fan_predict_board(tests.tok('B'), null) -> 'stats' ->> 'streak')::int, 0, 'B streak broken');
select is((public.service_fan_predict_board(tests.tok('B'), null) -> 'stats' ->> 'participants')::int, 2, 'two participants');
select is((select h ->> 'state' from jsonb_array_elements(public.service_fan_predict_board(tests.tok('A'), null) -> 'history') h
           where h ->> 'match_id' = tests.m2()::text), 'void', 'postponed match is void');
select is((select (h ->> 'points')::int from jsonb_array_elements(public.service_fan_predict_board(tests.tok('A'), null) -> 'history') h
           where h ->> 'match_id' = tests.m1()::text), 3, 'history shows points vs result');
select throws_ok($$ select tests.p('A', tests.m1(), 5, 5) $$, 'EK409', null, 'cannot change after kick-off');

-- Leaderboard rows now carry streak and correct.
select is(public.service_fan_leaderboard('all', null, null, 10) -> 'rows' -> 0 ->> 'streak', '1', 'leaderboard streak');
select is(public.service_fan_leaderboard('all', null, null, 10) -> 'rows' -> 1 ->> 'correct', '0', 'leaderboard correct count');
-- Competition filter.
select is(jsonb_array_length(public.service_fan_predict_board(tests.tok('A'), gen_random_uuid()) -> 'history'), 0, 'competition filter');

select * from finish();
rollback;
