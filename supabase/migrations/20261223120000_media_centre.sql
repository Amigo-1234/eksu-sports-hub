-- Phase 3: Media Centre and team media representatives.
--
-- Additive only. Nothing existing is altered except one new nullable column on
-- news_posts (credit). New:
--   * role MEDIA (team media representative). It is NOT staff: private.is_staff /
--     is_active_staff list ADMIN, MANAGER, OPERATOR by name, so MEDIA gains no
--     operator or admin access anywhere.
--   * media_rep_teams   which teams each representative covers (history kept).
--   * media_items       photo sets, videos and story proposals + editorial state.
--   * media_item_events per-item history (submissions, feedback, decisions).
--   * storage buckets   media-uploads (PRIVATE: originals awaiting review) and
--                       media-public (PUBLIC: copies made on publish, by the
--                       server only). Both inside the existing Supabase plan.
-- All writes go through SECURITY DEFINER RPCs that check the caller's role and
-- team. The public reads published rows only, and only public columns.

-- ── Role ─────────────────────────────────────────────────────────────────────
insert into public.roles (code, description)
values ('MEDIA', 'Team media representative: submits photos, videos and stories for assigned teams')
on conflict (code) do nothing;

alter table public.news_posts add column if not exists credit text check (credit is null or char_length(credit) <= 160);

-- ── Tables ───────────────────────────────────────────────────────────────────
create table if not exists public.media_rep_teams (
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id),
  assigned_by uuid references public.profiles(id),
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id),
  primary key (user_id, team_id)
);
alter table public.media_rep_teams enable row level security;
revoke all on public.media_rep_teams from anon, authenticated;

create table if not exists public.media_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('PHOTOS', 'VIDEO', 'STORY')),
  status text not null default 'DRAFT'
    check (status in ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'REJECTED', 'REMOVED')),
  category text not null default 'OTHER'
    check (category in ('HIGHLIGHTS', 'INTERVIEW', 'TRAINING', 'BEHIND_THE_SCENES', 'ARRIVALS', 'DOCUMENTARY', 'PROMO',
                        'ANNOUNCEMENT', 'MATCHDAY', 'PORTRAITS', 'TEAM_PHOTO', 'EVENT', 'MATCH_REPORT', 'TEAM_NEWS', 'OTHER')),
  title text not null default '' check (char_length(title) <= 140),
  description text not null default '' check (char_length(description) <= 2000),
  body text not null default '' check (char_length(body) <= 20000),
  team_id uuid references public.teams(id),
  match_id uuid references public.matches(id),
  competition_id uuid references public.competitions(id),
  player_ids uuid[] not null default '{}' check (cardinality(player_ids) <= 30),
  video_provider text check (video_provider in ('youtube')),
  video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  video_channel text check (char_length(video_channel) <= 200),
  video_channel_url text check (char_length(video_channel_url) <= 300),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 40),
  public_photos jsonb not null default '[]'::jsonb check (jsonb_typeof(public_photos) = 'array'),
  credit text not null default '' check (char_length(credit) <= 120),
  rights_confirmed_at timestamptz,
  people_consent text check (people_consent in ('NO_PEOPLE', 'ADULTS', 'MINORS_GUARDIAN_CONSENT')),
  featured boolean not null default false,
  slug text unique check (slug ~ '^[a-z0-9-]{3,120}$'),
  feedback text check (char_length(feedback) <= 2000),
  news_post_id uuid references public.news_posts(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  published_by uuid references public.profiles(id),
  published_at timestamptz,
  removed_by uuid references public.profiles(id),
  removed_at timestamptz,
  check (kind <> 'VIDEO' or video_id is not null or status = 'DRAFT'),
  check (status <> 'PUBLISHED' or (slug is not null and published_at is not null and kind in ('PHOTOS', 'VIDEO')))
);
create index if not exists media_items_public_idx on public.media_items (published_at desc) where status = 'PUBLISHED';
create index if not exists media_items_team_idx on public.media_items (team_id, published_at desc);
create index if not exists media_items_match_idx on public.media_items (match_id) where match_id is not null;
create index if not exists media_items_competition_idx on public.media_items (competition_id) where competition_id is not null;
create index if not exists media_items_players_idx on public.media_items using gin (player_ids);
create index if not exists media_items_creator_idx on public.media_items (created_by, updated_at desc);
create index if not exists media_items_status_idx on public.media_items (status, updated_at desc);
-- One public page per video: the same YouTube video cannot be published twice.
create unique index if not exists media_items_one_published_video on public.media_items (video_provider, video_id) where status = 'PUBLISHED';

alter table public.media_items enable row level security;
revoke all on public.media_items from anon, authenticated;
-- The public sees published items only, and only these columns (no private
-- upload paths, feedback, people or story notes).
grant select (id, kind, status, category, title, description, team_id, match_id, competition_id, player_ids,
  video_provider, video_id, public_photos, credit, featured, slug, published_at, updated_at)
  on public.media_items to anon, authenticated;
drop policy if exists "published media is public" on public.media_items;
create policy "published media is public" on public.media_items for select to anon, authenticated using (status = 'PUBLISHED');

create table if not exists public.media_item_events (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.media_items(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  action text not null,
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists media_item_events_item_idx on public.media_item_events (item_id, id);
alter table public.media_item_events enable row level security;
revoke all on public.media_item_events from anon, authenticated;

-- ── Helpers ──────────────────────────────────────────────────────────────────
create or replace function private.is_media_rep_for(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_team is not null and private.has_role('MEDIA') and exists (
    select 1 from public.media_rep_teams t
    where t.user_id = auth.uid() and t.team_id = p_team and t.revoked_at is null
  );
$$;

create or replace function private.require_media()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to continue' using errcode = 'EK401';
  end if;
  if not (private.has_role('ADMIN') or private.has_role('MEDIA')) then
    raise exception 'Media representative access required' using errcode = 'EK403';
  end if;
end $$;

create or replace function private.media_log(p_item uuid, p_action text, p_note text)
returns void language sql security definer set search_path = '' as $$
  insert into public.media_item_events (item_id, actor_id, action, note) values (p_item, auth.uid(), p_action, nullif(btrim(coalesce(p_note, '')), ''));
$$;

/*
 * Upload paths (bucket media-uploads):
 *   <team uuid>/<uploader uuid>/<sha256 hex 16-64>.(jpg|webp)      full size
 *   <team uuid>/<uploader uuid>/<sha256 hex 16-64>-t.(jpg|webp)    thumbnail
 *   admin/<uploader uuid>/...                                     (admins only)
 * The content hash in the name means re-uploading the same photo is a no-op.
 */
create or replace function private.media_can_upload(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare parts text[]; v_team uuid;
begin
  if auth.uid() is null or p_name !~ '^(admin|[0-9a-f-]{36})/[0-9a-f-]{36}/[0-9a-f]{16,64}(-t)?\.(jpg|webp)$' then
    return false;
  end if;
  parts := string_to_array(p_name, '/');
  if parts[2] <> auth.uid()::text then return false; end if;
  -- At most 400 files a day per person (a full matchday gallery is ~2 x 40).
  if (select count(*) from storage.objects o where o.bucket_id = 'media-uploads' and o.owner_id = auth.uid()::text
      and o.created_at > now() - interval '1 day') >= 400 then
    return false;
  end if;
  if parts[1] = 'admin' then return private.has_role('ADMIN'); end if;
  v_team := parts[1]::uuid;
  return private.has_role('ADMIN') or private.is_media_rep_for(v_team);
end $$;

-- ── Storage ──────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media-uploads', 'media-uploads', false, 6291456, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media-public', 'media-public', true, 6291456, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "media reps upload to their team folder" on storage.objects;
create policy "media reps upload to their team folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media-uploads' and private.media_can_upload(name));
drop policy if exists "media uploads readable by uploader and admins" on storage.objects;
create policy "media uploads readable by uploader and admins" on storage.objects for select to authenticated
  using (bucket_id = 'media-uploads' and (owner_id = auth.uid()::text or private.has_role('ADMIN')));
-- media-public: no policies. Only the server (secret key) writes it; the
-- bucket is public, so published files are readable by URL.

-- ── Validation shared by save ────────────────────────────────────────────────
create or replace function private.media_clean_photos(p_photos jsonb, p_owner uuid, p_team uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; v_out jsonb := '[]'::jsonb; v_path text; v_thumb text; v_prefix text; v_alt text; v_caption text; w int; h int;
begin
  if p_photos is null then return '[]'::jsonb; end if;
  if jsonb_typeof(p_photos) <> 'array' or jsonb_array_length(p_photos) > 40 then
    raise exception 'At most 40 photos per submission' using errcode = 'EK422';
  end if;
  v_prefix := coalesce(p_team::text, 'admin') || '/' || p_owner::text || '/';
  for r in select * from jsonb_array_elements(p_photos) loop
    v_path := r->>'path'; v_thumb := r->>'thumb';
    v_alt := left(btrim(coalesce(r->>'alt', '')), 200);
    v_caption := left(btrim(coalesce(r->>'caption', '')), 300);
    w := (r->>'width')::int; h := (r->>'height')::int;
    if v_path is null or v_thumb is null
       or not (starts_with(v_path, v_prefix) or (private.has_role('ADMIN') and v_path ~ '^(admin|[0-9a-f-]{36})/[0-9a-f-]{36}/'))
       or v_path !~ '/[0-9a-f]{16,64}\.(jpg|webp)$' or v_thumb <> regexp_replace(v_path, '\.(jpg|webp)$', '-t.\1') then
      raise exception 'A photo is not in the right upload folder. Upload it again.' using errcode = 'EK422';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'media-uploads' and o.name = v_path)
       or not exists (select 1 from storage.objects o where o.bucket_id = 'media-uploads' and o.name = v_thumb) then
      raise exception 'A photo upload did not finish. Upload it again.' using errcode = 'EK422';
    end if;
    if w is null or h is null or w < 1 or h < 1 or w > 8000 or h > 8000 then
      raise exception 'A photo has invalid dimensions' using errcode = 'EK422';
    end if;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('path', v_path, 'thumb', v_thumb, 'width', w, 'height', h,
      'alt', nullif(v_alt, ''), 'caption', nullif(v_caption, ''))));
  end loop;
  return v_out;
end $$;

