-- Likes and comments on Media Centre posts (Fan Zone, target kind 'media').
begin;
\ir helpers.inc
select no_plan();

create temp table dev (k text primary key, token text);
insert into dev (k, token) select k, public.service_audience_register(null) ->> 'token' from unnest(array['A', 'B', 'C', 'D']) k;
create or replace function tests.tok(p text) returns text language sql stable as $$ select token from dev where k = p $$;
select public.service_visitor_join(tests.tok('A'), 'Ada', null, 'qa');
select tests.make_user('media-admin@test.local', '{ADMIN}');
insert into public.media_items (id, kind, status, title, publisher, video_provider, video_id, slug, published_at, created_by) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'VIDEO', 'PUBLISHED', 'Live post', 'PLATFORM', 'youtube', 'aaaaaaaaaaa', 'live-post', now(), (select id from auth.users where email = 'media-admin@test.local')),
  ('aaaaaaaa-2222-4222-8222-222222222222', 'VIDEO', 'DRAFT', 'Draft post', 'PLATFORM', 'youtube', 'bbbbbbbbbbb', null, null, (select id from auth.users where email = 'media-admin@test.local'));
create or replace function tests.live() returns text language sql immutable as $$ select 'aaaaaaaa-1111-4111-8111-111111111111' $$;
create or replace function tests.act(p_dev text, p_action text, p jsonb default '{}') returns jsonb language sql as $$
  select public.service_fan_act(tests.tok(p_dev), 'media', tests.live(), p_action, p) $$;
create or replace function tests.counts(p_dev text default null) returns jsonb language sql as $$
  select public.service_media_counts(array[tests.live(), 'aaaaaaaa-2222-4222-8222-222222222222']::uuid[], tests.tok(p_dev)) $$;

select is((tests.act('A', 'like') ->> 'likes')::int, 1, 'a published post can be liked');
select is((tests.act('A', 'like') ->> 'likes')::int, 1, 'once per device');
select is((tests.act('B', 'like') ->> 'likes')::int, 2, 'by several devices');
select throws_ok($$ select public.service_fan_act(tests.tok('A'), 'media', 'aaaaaaaa-2222-4222-8222-222222222222', 'like') $$, 'EK404', null, 'a draft cannot be liked');
select throws_ok($$ select public.service_fan_feed('media', gen_random_uuid()::text, null, 50) $$, 'EK404', null, 'nor an unknown post');
select throws_ok($$ select public.service_fan_feed('media', 'live-post', null, 50) $$, 'EK404', null, 'nor a slug');
select throws_ok($$ select tests.act('B', 'comment', '{"body":"no name"}') $$, 'EK401', null, 'commenting needs a name');
select throws_ok($$ select tests.act('A', 'comment', '{"body":"see www.spam.com"}') $$, 'EK422', null, 'links are refused');
select is((tests.act('A', 'comment', '{"body":"What a video"}') ->> 'comment_count')::int, 1, 'a named fan comments');
select throws_ok($$ select tests.act('A', 'vote', '{"pick":"HOME"}') $$, 'EK422', null, 'votes stay with matches');

select is(tests.counts('A') -> tests.live(), '{"likes": 2, "liked": true, "comments": 1}'::jsonb, 'feed totals, with own like');
select is(tests.counts() -> tests.live() ->> 'liked', 'false', 'no device: nothing is liked');
select is((select count(*)::int from jsonb_object_keys(tests.counts())), 1, 'drafts are left out of the totals');
select throws_ok($$ select public.service_media_counts(array(select gen_random_uuid() from generate_series(1, 21))) $$, 'EK422', null, 'at most 20 posts');

select tests.act(k, 'report', jsonb_build_object('comment_id', (select id from public.fan_comments where target_id = tests.live()))) from unnest(array['B', 'C', 'D']) k;
select is(tests.counts() -> tests.live() ->> 'comments', '0', 'three reports hide a comment and it leaves the total');

select tests.login_anon();
select throws_ok($$ select public.service_media_counts('{}'::uuid[]) $$, '42501', null, 'browsers cannot call the totals function');
reset role;

update public.media_items set status = 'APPROVED' where id = tests.live()::uuid;
select throws_ok($$ select tests.act('A', 'like') $$, 'EK404', null, 'an unpublished post is closed');
select is((select count(*)::int from public.fan_reactions where target_id = tests.live()), 2, 'but keeps its likes');
delete from public.media_items where id = tests.live()::uuid;
select is((select count(*)::int from public.fan_reactions where target_id = tests.live()) + (select count(*)::int from public.fan_comments where target_id = tests.live()), 0, 'deleting it removes likes and comments');

select * from finish();
rollback;
