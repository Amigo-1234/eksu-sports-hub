-- Admin-managed crests (teams.crest_path) and site settings (homepage countdown).
begin;
\ir helpers.inc
select no_plan();

create temp table u as select tests.make_user('crest27@test.local', array['ADMIN']) as admin,
  tests.make_user('crest27-op@test.local', array['OPERATOR']) as op;
grant select on u to anon, authenticated;

select tests.login((select admin from u));
select lives_ok(format($$ update public.teams set crest_path = 'crests/%s/abcDEF_12-xyz.png' where id = %L $$, tests.home(), tests.home()),
  'admin sets an uploaded crest');
select throws_ok(format($$ update public.teams set crest_path = '../evil.png' where id = %L $$, tests.home()),
  '23514', null, 'crest path must be a crests/<team>/<name>.png file');
select lives_ok($$ insert into public.site_settings (key, value) values ('featured_match', '{"matchId":"x","kicker":"Matchday"}') $$,
  'admin features a match');
select lives_ok($$ update public.site_settings set value = 'null' where key = 'featured_match' $$, 'admin turns the banner off');
select throws_ok($$ insert into public.site_settings (key, value) values ('other', '{}') $$, '23514', null, 'only known settings');

select tests.login((select op from u));
select is((select count(*)::int from public.site_settings), 1, 'staff read settings');
select lives_ok($$ update public.site_settings set value = '{}' $$, 'non-admin update runs');
select is((select value from public.site_settings where key = 'featured_match'), 'null'::jsonb, '...but changes nothing');
select throws_ok($$ insert into public.site_settings (key, value) values ('featured_match', '{}') $$, '42501', null, 'non-admins cannot add settings');

reset role;
set local role anon;
select is((select count(*)::int from public.site_settings), 1, 'the public reads settings');
select is((select crest_path from public.teams where id = tests.home()) like 'crests/%', true, 'the public reads crest paths');
select throws_ok($$ insert into public.site_settings (key, value) values ('featured_match', '{}') $$, '42501', null, 'the public cannot write settings');
reset role;

select * from finish();
rollback;
