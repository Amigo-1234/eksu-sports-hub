-- Team followers: needs the light sign-in, idempotent, count public, nothing personal exposed.
begin;
\ir helpers.inc
select no_plan();

create temp table dev (k text primary key, token text);
insert into dev (k, token) select k, public.service_audience_register(null) ->> 'token' from unnest(array['A', 'B']) k;
create or replace function tests.tok(p text) returns text language sql stable as $$ select token from dev where k = p $$;

select is(public.service_team_follow_state(tests.tok('A'), tests.home()) ->> 'signed_in', 'false', 'new device is not signed in');
select throws_ok($$ select public.service_team_follow(tests.tok('A'), tests.home(), true) $$, 'EK403', null, 'following needs the light sign-in');
select public.service_visitor_join(tests.tok('A'), 'Ada', null, null);
select public.service_visitor_join(tests.tok('B'), 'Bola', null, null);
select is(public.service_team_follow(tests.tok('A'), tests.home(), true) ->> 'following', 'true', 'signed-in fan follows');
select is(public.service_team_follow(tests.tok('A'), tests.home(), true) ->> 'count', '1', 'following twice does not double count');
select is(public.service_team_follow(tests.tok('B'), tests.home(), true) ->> 'count', '2', 'a second fan');
select is(public.service_team_follow(tests.tok('A'), tests.away(), true) ->> 'following', 'true', 'one fan can follow several teams');
select is(array_length(public.service_followed_teams(tests.tok('A')), 1), 2, 'followed teams list');
select is(public.service_team_follow(tests.tok('B'), tests.home(), false) ->> 'count', '1', 'unfollow');
select is(public.service_followed_teams('garbage'), '{}'::uuid[], 'unknown device follows nothing');
select is(public.service_team_follow_state('garbage', tests.home()) ->> 'count', '1', 'state for unknown device still shows the count');
select throws_ok($$ select public.service_team_follow(tests.tok('A'), '00000000-0000-4000-8000-000000000000', true) $$, 'EK404', null, 'unknown team');

select tests.login_anon();
select is(public.public_team_followers(tests.home()), 1, 'anyone can see the count');
select throws_ok($$ select * from public.team_followers $$, '42501', null, 'follower rows are never readable');
select throws_ok($$ select public.service_team_follow_state('x', tests.home()) $$, '42501', null, 'service functions are server-only');
reset role;
-- No push subscription is created by following.
select is((select count(*)::int from public.team_notification_preferences), 0, 'following never enables push alerts');

select * from finish();
rollback;
