-- Fan V2 Phase 3: badge facts, pausing predictions, name moderation, anomalies, audit.
begin;
\ir helpers.inc
select no_plan();

create temp table dev (k text primary key, token text);
insert into dev (k, token) select k, public.service_audience_register(null) ->> 'token' from unnest(array['A', 'B', 'N']) k;
create or replace function tests.tok(p text) returns text language sql stable as $$ select token from dev where k = p $$;
select public.service_visitor_join(tests.tok('A'), 'Ada', null, 'qa');
select public.service_visitor_join(tests.tok('B'), 'ada ', null, 'qa');
create or replace function tests.p(p_dev text, p_match uuid, h int, a int) returns jsonb language sql as $$
  select public.service_fan_games_act(tests.tok(p_dev), p_match, 'predict', jsonb_build_object('home', h, 'away', a)) $$;
create temp table u as select tests.make_user('p3@test.local', array['ADMIN']) as admin, tests.make_user('p3-op@test.local', array['OPERATOR']) as op;
grant select on u to anon, authenticated;
grant select on dev to anon, authenticated;
create temp table bdev as select device_id as id from public.site_visitors where display_name = 'ada';
grant select on bdev to anon, authenticated;
create temp table comp as select competition_id as id from public.matches where id = tests.m1();
grant select on comp to anon, authenticated;

update public.matches set scheduled_at = now() + interval '1 day' where id in (tests.m1(), tests.m2());

-- Locked down.
select tests.login_anon();
select throws_ok($$ select public.service_fan_extras(null) $$, '42501', null, 'anon cannot call extras');
select throws_ok($$ select public.admin_fan_moderation(null) $$, null, null, 'anon cannot moderate');
reset role;

select is(public.service_fan_extras(null) -> 'badges', 'null'::jsonb, 'no badges without a device');
select is((public.service_fan_extras(tests.tok('N')) -> 'badges' ->> 'submitted')::int, 0, 'new fan has no predictions');

-- Predictions and badge facts.
select lives_ok($$ select tests.p('A', tests.m1(), 2, 0) $$, 'A predicts m1');
select lives_ok($$ select tests.p('B', tests.m1(), 0, 1) $$, 'B predicts m1');
update public.matches set scheduled_at = now() - interval '2 hours', status = 'FT', home_score = 2, away_score = 0, finished_at = now() where id = tests.m1();
select is((public.service_fan_extras(tests.tok('A')) -> 'badges') - 'champion_of' - 'vc_predictions',
  '{"submitted":1,"settled":1,"correct":1,"exact":1,"best_streak":1,"rank_all":1}'::jsonb, 'A badge facts');
select is((public.service_fan_extras(tests.tok('B')) -> 'badges' ->> 'best_streak')::int, 0, 'B no streak');

-- Pausing (admin only, audited, enforced by the database).
select tests.login((select op from u));
select throws_ok($$ select public.admin_set_predictions_paused((select id from comp), true) $$, null, null, 'operator cannot pause');
select tests.login((select admin from u));
select lives_ok($$ select public.admin_set_predictions_paused((select id from comp), true) $$, 'admin pauses');
reset role;
select ok(public.service_fan_extras(null) -> 'paused' ? (select id from comp)::text, 'paused competition listed');
select throws_ok($$ select tests.p('A', tests.m2(), 1, 1) $$, 'EK409', 'Predictions are paused for this competition.', 'paused competition refuses predictions');
select tests.login((select admin from u));
select lives_ok($$ select public.admin_set_predictions_paused((select id from comp), false) $$, 'admin resumes');
reset role;
select lives_ok($$ select tests.p('A', tests.m2(), 1, 1) $$, 'predictions work again');

-- Name moderation.
select tests.login((select admin from u));
select is((select (public.admin_fan_moderation(null) -> 'duplicate_names' -> 0 ->> 'devices')::int), 2, 'duplicate names flagged');
select throws_ok($$ select public.admin_fan_rename((select id from bdev), '') $$, 'EK422', null, 'name required');
select lives_ok($$ select public.admin_fan_rename((select id from bdev), 'Fan 2') $$, 'admin renames');
select is(jsonb_array_length(public.admin_fan_moderation(null) -> 'duplicate_names'), 0, 'no more duplicates');
select is(jsonb_array_length(public.admin_fan_moderation('Fan 2') -> 'fans'), 1, 'search by name');
select is((public.admin_fan_moderation(null) ->> 'late_predictions')::int, 2, 'predictions saved after the listed kick-off are flagged (kick-off moved earlier)');
select is((select array_agg(a ->> 'action' order by a ->> 'action') from jsonb_array_elements(public.admin_fan_moderation(null) -> 'audit') a),
  array['FAN_NAME_CHANGED', 'FAN_PREDICTIONS_PAUSED', 'FAN_PREDICTIONS_RESUMED'], 'audit trail');
select ok(not (public.admin_fan_moderation(null) -> 'fans' -> 0 ? 'contact'), 'no contact details exposed');
reset role;

-- Points are untouched by renames.
select is((public.service_fan_predict_board(tests.tok('B'), null) -> 'stats' ->> 'points')::int, 0, 'renamed fan keeps points');

select * from finish();
rollback;
