-- Faculty supporters (fair points, 14-day switch) and fan polls (one vote, admin create/close).
begin;
\ir helpers.inc
select no_plan();

create temp table dev (k text primary key, token text);
insert into dev (k, token) select k, public.service_audience_register(null) ->> 'token' from unnest(array['A', 'B', 'C', 'N']) k;
create or replace function tests.tok(p text) returns text language sql stable as $$ select token from dev where k = p $$;
select public.service_visitor_join(tests.tok('A'), 'Ada', null, 'qa');
select public.service_visitor_join(tests.tok('B'), 'Bayo', null, 'qa');
select public.service_visitor_join(tests.tok('C'), 'Chidi', null, 'qa');
insert into public.faculties (name, code) values ('Test Engineering', 'TEN'), ('Test Science', 'TSC') on conflict do nothing;
create or replace function tests.fac(p text) returns uuid language sql stable as $$ select id from public.faculties where code = p $$;
create temp table u as select tests.make_user('poll29@test.local', array['ADMIN']) as admin, tests.make_user('poll29-op@test.local', array['OPERATOR']) as op;
grant select on u to anon, authenticated;
grant select on dev to anon, authenticated;

-- Locked down.
select tests.login_anon();
select throws_ok($$ select count(*) from public.fan_supporters $$, '42501', null, 'anon cannot read supporters');
select throws_ok($$ select public.service_fan_polls(null, null) $$, '42501', null, 'anon cannot call polls directly');
reset role;

-- Supporters.
select throws_ok(format($$ select public.service_fan_support(%L, %L) $$, tests.tok('N'), tests.fac('TEN')), 'EK401', null, 'nickname needed');
select throws_ok(format($$ select public.service_fan_support(%L, %L) $$, tests.tok('A'), gen_random_uuid()), 'EK422', null, 'real faculty needed');
select is(public.service_fan_support(tests.tok('A'), tests.fac('TEN')) -> 'me' ->> 'name', 'Test Engineering', 'A supports Engineering');
select lives_ok(format($$ select public.service_fan_support(%L, %L) $$, tests.tok('B'), tests.fac('TEN')), 'B supports Engineering');
select lives_ok(format($$ select public.service_fan_support(%L, %L) $$, tests.tok('C'), tests.fac('TSC')), 'C supports Science');
select throws_ok(format($$ select public.service_fan_support(%L, %L) $$, tests.tok('A'), tests.fac('TSC')), 'EK409', null, 'no switching within 14 days');
select lives_ok(format($$ select public.service_fan_support(%L, %L) $$, tests.tok('A'), tests.fac('TEN')), 'same faculty again is fine');

-- Points only from matches after joining. Backdate joins, predict, finish m1 2-1.
update public.fan_supporters set since = now() - interval '3 days';
update public.matches set scheduled_at = now() + interval '1 day' where id = tests.m1();
select public.service_fan_games_act(tests.tok('A'), tests.m1(), 'predict', '{"home":2,"away":1}');
select public.service_fan_games_act(tests.tok('B'), tests.m1(), 'predict', '{"home":0,"away":1}');
select public.service_fan_games_act(tests.tok('C'), tests.m1(), 'predict', '{"home":1,"away":0}');
update public.matches set scheduled_at = now() - interval '2 hours', status = 'FT', home_score = 2, away_score = 1, finished_at = now() where id = tests.m1();

select is((select (r ->> 'points')::int from jsonb_array_elements(public.service_fan_faculty_board(null, null) -> 'rows') r where r ->> 'code' = 'TEN'), 3, 'Engineering 3 points (A exact, B wrong)');
select is((select (r ->> 'avg')::numeric from jsonb_array_elements(public.service_fan_faculty_board(null, null) -> 'rows') r where r ->> 'code' = 'TEN'), 1.5, 'Engineering average 1.5');
select is((select (r ->> 'points')::int from jsonb_array_elements(public.service_fan_faculty_board(null, null) -> 'rows') r where r ->> 'code' = 'TSC'), 1, 'Science 1 point');
select is((select (r ->> 'accuracy')::int from jsonb_array_elements(public.service_fan_faculty_board(null, null) -> 'rows') r where r ->> 'code' = 'TEN'), 50, 'Engineering accuracy 50%');
select is(public.service_fan_faculty_board(tests.tok('B'), null) -> 'my_faculty_fans' -> 0 ->> 'name', 'Ada', 'my faculty fans list');

-- Switching after 14 days: C moves to Engineering, brings no old points.
update public.fan_supporters set since = now() - interval '15 days' where device_id = (select device_id from public.fan_supporters fs join public.faculties f on f.id = fs.faculty_id where f.code = 'TSC');
select lives_ok(format($$ select public.service_fan_support(%L, %L) $$, tests.tok('C'), tests.fac('TEN')), 'C switches after 14 days');
select is((select (r ->> 'points')::int from jsonb_array_elements(public.service_fan_faculty_board(null, null) -> 'rows') r where r ->> 'code' = 'TEN'), 3, 'switcher brings no old points');

-- Polls: admin only.
select tests.login((select op from u));
select throws_ok($$ select public.admin_create_poll('Who wins the VC Cup?', array['Engineering', 'Science']) $$, null, null, 'non-admin cannot create polls');
select tests.login((select admin from u));
select throws_ok($$ select public.admin_create_poll('Hi', array['A', 'B']) $$, 'EK422', null, 'question too short');
select throws_ok($$ select public.admin_create_poll('Who wins the VC Cup?', array['Engineering', ' engineering ', '']) $$, 'EK422', null, 'needs 2 distinct answers');
create temp table poll as select public.admin_create_poll('Who wins the VC Cup?', array['Engineering', 'Science', 'Arts', 'Science']) as id;
grant select on poll to anon, authenticated;
select is((select jsonb_array_length(x -> 'options') from jsonb_array_elements(public.admin_fan_overview() -> 'polls') x where x ->> 'id' = (select id from poll)::text), 3, 'duplicates removed, 3 answers');
reset role;

select is(public.service_fan_poll_vote(tests.tok('A'), (select id from poll), 'o1') ->> 'mine', 'o1', 'A votes');
select lives_ok($$ select public.service_fan_poll_vote(tests.tok('N'), (select id from poll), 'o2') $$, 'anyone with a device can vote');
select throws_ok($$ select public.service_fan_poll_vote(tests.tok('A'), (select id from poll), 'o2') $$, 'EK409', null, 'one vote per poll');
select throws_ok($$ select public.service_fan_poll_vote(tests.tok('B'), (select id from poll), 'o9') $$, 'EK422', null, 'unknown answer refused');
select is((select (x ->> 'total')::int from jsonb_array_elements(public.service_fan_polls(null, null)) x where x ->> 'id' = (select id from poll)::text), 2, 'two votes counted');

select tests.login((select admin from u));
select lives_ok($$ select public.admin_close_poll((select id from poll)) $$, 'admin closes the poll');
select ok(exists (select 1 from public.audit_log where action = 'FAN_POLL_CLOSED'), 'closing is audited');
reset role;
select throws_ok($$ select public.service_fan_poll_vote(tests.tok('B'), (select id from poll), 'o1') $$, 'EK409', null, 'closed poll refuses votes');
select is((select x ->> 'status' from jsonb_array_elements(public.service_fan_polls(null, null)) x where x ->> 'id' = (select id from poll)::text), 'CLOSED', 'closed poll still shows results');

select * from finish();
rollback;
