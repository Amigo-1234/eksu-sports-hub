-- News CMS (V2 phase 3). Additive only.
--
-- 1. news-media bucket: public read (photos appear on public stories); no
--    client write policies at all — the Next.js server uploads with the
--    secret key after checking the user is an ADMIN and the file is an image.
-- 2. news_posts gains photos (ordered, with alt text and captions) and links
--    to teams and a competition, so stories appear on those pages.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news-media', 'news-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.news_posts
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists team_ids uuid[] not null default '{}',
  add column if not exists competition_id uuid references public.competitions (id) on delete set null;

-- Photos: up to 12, each {path, alt, caption?, width, height}, stored under posts/.
create or replace function private.valid_news_images(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 12
    and not exists (
      select 1 from jsonb_array_elements(p) i
      where jsonb_typeof(i) <> 'object'
         or coalesce(i ->> 'path', '') !~ '^posts/[a-z0-9-]{1,90}/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp)$'
         or char_length(coalesce(i ->> 'alt', '')) not between 1 and 200
         or char_length(coalesce(i ->> 'caption', '')) > 300
         or coalesce((i ->> 'width')::numeric, 0) not between 1 and 20000
         or coalesce((i ->> 'height')::numeric, 0) not between 1 and 20000);
$$;

revoke all on function private.valid_news_images(jsonb) from public, anon, authenticated;

-- Checked by a trigger (runs as its owner), so no extra function grants are needed.
create or replace function private.guard_news_images()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.valid_news_images(new.images) then
    raise exception 'Each photo needs a description, at most 12 photos per story' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.guard_news_images() from public, anon, authenticated;
drop trigger if exists news_posts_images on public.news_posts;
create trigger news_posts_images before insert or update of images on public.news_posts
  for each row execute function private.guard_news_images();
alter table public.news_posts drop constraint if exists news_team_ids_size;
alter table public.news_posts add constraint news_team_ids_size check (cardinality(team_ids) <= 10);
create index if not exists news_posts_team_ids_idx on public.news_posts using gin (team_ids);
