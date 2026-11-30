-- News CMS: photo list rules, team/competition links, public bucket with no client writes.
begin;
\ir helpers.inc
select no_plan();

create temp table u as select tests.make_user('news23@test.local', array['ADMIN']) as admin;
grant select on u to anon, authenticated;
select tests.login((select admin from u));
select lives_ok($$ insert into public.news_posts (slug, title, images, team_ids)
  values ('derby-photos', 'Derby photos', '[{"path":"posts/derby-photos/AbCdEfGh12345678.jpg","alt":"Players celebrate","caption":"Full-time","width":1600,"height":900}]',
          array[tests.home(), tests.away()]) $$, 'admin saves a story with a photo and linked teams');
select throws_ok($$ insert into public.news_posts (slug, title, images) values ('bad-alt', 'Bad alt',
  '[{"path":"posts/bad-alt/AbCdEfGh12345678.jpg","alt":"","width":10,"height":10}]') $$, '23514', null, 'every photo needs alt text');
select throws_ok($$ insert into public.news_posts (slug, title, images) values ('bad-path', 'Bad path',
  '[{"path":"registration/x/AbCdEfGh12345678.jpg","alt":"x","width":10,"height":10}]') $$, '23514', null, 'photos must live under posts/');
select throws_ok($$ insert into public.news_posts (slug, title, images) values ('too-many', 'Too many', (
  select jsonb_agg(jsonb_build_object('path', 'posts/too-many/AbCdEfGh1234567' || g || '.jpg', 'alt', 'x', 'width', 10, 'height', 10)) from generate_series(1, 13) g)) $$,
  '23514', null, 'at most 12 photos');
reset role;
select is((select public from storage.buckets where id = 'news-media'), true, 'news photos are publicly readable');
select is((select count(*)::int from pg_policies where tablename = 'objects' and policyname ilike '%news%'), 0, 'no client write policy on storage for news photos');

select * from finish();
rollback;
