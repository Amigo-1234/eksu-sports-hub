-- AI Newsroom: SEO fields, player links, AI usage log (admins only, own rows, append-only).
begin;
\ir helpers.inc
select no_plan();

create temp table u as select tests.make_user('newsai26@test.local', array['ADMIN']) as admin,
  tests.make_user('newsai26-op@test.local', array['OPERATOR']) as op;
grant select on u to anon, authenticated;

select tests.login((select admin from u));
select lives_ok($$ insert into public.news_posts (slug, title, seo_title, seo_description, player_ids)
  values ('ai-seo', 'AI SEO story', 'Galacticos warm up for the derby', 'EKSU Galacticos prepared on Tuesday.', array[gen_random_uuid()]) $$,
  'admin saves SEO fields and linked players');
select throws_ok($$ insert into public.news_posts (slug, title, seo_title) values ('ai-long', 'Long', repeat('x', 71)) $$,
  '23514', null, 'SEO title is at most 70 characters');
select throws_ok($$ insert into public.news_posts (slug, title, seo_description) values ('ai-desc', 'Desc', repeat('x', 161)) $$,
  '23514', null, 'meta description is at most 160 characters');
select throws_ok($$ insert into public.news_posts (slug, title, player_ids) values ('ai-many', 'Many',
  (select array_agg(gen_random_uuid()) from generate_series(1, 21))) $$, '23514', null, 'at most 20 linked players');

select lives_ok($$ insert into public.news_ai_usage (action, model, ok, image_count) values ('generate', 'gemini-3.8-flash', true, 2) $$,
  'admin logs their own AI request');
select is((select admin_id from public.news_ai_usage order by id desc limit 1), (select admin from u), 'the row records the admin');
select lives_ok($$ insert into public.news_ai_usage (action, model, ok, image_count) values ('fixtures', 'gemini-3.5-flash-lite', true, 1), ('squad', 'gemini-3.5-flash-lite', false, 1), ('caption', 'gemini-3.5-flash-lite', true, 0), ('announcement', 'gemini-3.5-flash-lite', true, 0), ('spotlight', 'gemini-3.5-flash-lite', true, 0) $$,
  'admin logs picture readings and Content Studio requests');
select throws_ok($$ insert into public.news_ai_usage (action, model, ok) values ('anything', 'x', true) $$, '23514', null, 'unknown AI actions are refused');
select throws_ok($$ insert into public.news_ai_usage (admin_id, action, model, ok) values ((select op from u), 'generate', 'x', true) $$,
  '42501', null, 'an admin cannot log a request as someone else');
select is((select count(*)::int from public.news_ai_usage), 6, 'admin reads the usage log');
select throws_ok($$ update public.news_ai_usage set ok = false $$, '42501', null, 'usage rows cannot be edited');
select throws_ok($$ delete from public.news_ai_usage $$, '42501', null, 'usage rows cannot be deleted');

select tests.login((select op from u));
select throws_ok($$ insert into public.news_ai_usage (action, model, ok) values ('generate', 'x', true) $$, '42501', null, 'non-admins cannot log AI usage');
select is((select count(*)::int from public.news_ai_usage), 0, 'non-admins cannot read AI usage');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.news_ai_usage $$, '42501', null, 'the public cannot read AI usage');
reset role;

select * from finish();
rollback;
