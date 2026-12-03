-- AI Newsroom (Gemini drafts). Additive only.
--
-- 1. news_posts gains optional SEO title / meta description and links to
--    players (the story editor's "Players in this story").
-- 2. news_ai_usage: one row per AI request from the news editor, so admins
--    see a usage counter and the server can rate-limit. Admins read all rows
--    and insert only their own; nobody updates or deletes them from a client.

alter table public.news_posts
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists player_ids uuid[] not null default '{}';

alter table public.news_posts drop constraint if exists news_seo_title_length;
alter table public.news_posts add constraint news_seo_title_length
  check (seo_title is null or char_length(btrim(seo_title)) between 1 and 70);
alter table public.news_posts drop constraint if exists news_seo_description_length;
alter table public.news_posts add constraint news_seo_description_length
  check (seo_description is null or char_length(btrim(seo_description)) between 1 and 160);
alter table public.news_posts drop constraint if exists news_player_ids_size;
alter table public.news_posts add constraint news_player_ids_size check (cardinality(player_ids) <= 20);
create index if not exists news_posts_player_ids_idx on public.news_posts using gin (player_ids);

create table if not exists public.news_ai_usage (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  admin_id uuid default auth.uid() references public.profiles (id) on delete set null,
  action text not null check (action in ('generate', 'transform')),
  model text not null check (char_length(model) between 1 and 60),
  mock boolean not null default false,
  ok boolean not null,
  error_code text check (error_code is null or char_length(error_code) <= 40),
  image_count smallint not null default 0 check (image_count between 0 and 12),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0)
);
create index if not exists news_ai_usage_recent_idx on public.news_ai_usage (created_at desc);
create index if not exists news_ai_usage_admin_idx on public.news_ai_usage (admin_id, created_at desc);

alter table public.news_ai_usage enable row level security;
alter table public.news_ai_usage force row level security;
revoke all on public.news_ai_usage from anon, authenticated;
grant select, insert on public.news_ai_usage to authenticated;

drop policy if exists "admins read ai usage" on public.news_ai_usage;
create policy "admins read ai usage" on public.news_ai_usage for select to authenticated
  using (private.has_role('ADMIN'));
drop policy if exists "admins log own ai usage" on public.news_ai_usage;
create policy "admins log own ai usage" on public.news_ai_usage for insert to authenticated
  with check (private.has_role('ADMIN') and admin_id = auth.uid());
