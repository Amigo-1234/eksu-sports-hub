-- Phase 6: EKSU Sports Hub as an official publisher, and direct video uploads
-- for administrators. Additive: no existing row or policy is removed.
--
--   * media_items.publisher   PLATFORM (EKSU Sports Hub, administrators only) or
--                             TEAM (the team in team_id). Enforced in media_save.
--   * media_items.team_ids    teams a platform post is about (links, not publisher).
--   * video_provider 'upload' an MP4 in the private bucket media-videos; the
--                             server copies it to media-public on publish.
--   * admin_media_post        saves, publishes or replaces an official post in one
--                             transaction (it is never half-updated).

alter table public.media_items
  add column if not exists publisher text not null default 'TEAM' check (publisher in ('PLATFORM', 'TEAM')),
  add column if not exists team_ids uuid[] not null default '{}' check (cardinality(team_ids) <= 20),
  add column if not exists video_file jsonb check (video_file is null or jsonb_typeof(video_file) = 'object'),
  add column if not exists public_video jsonb check (public_video is null or jsonb_typeof(public_video) = 'object');
update public.media_items set publisher = 'PLATFORM' where team_id is null and publisher = 'TEAM';

do $$
declare c record;
begin
  -- Widen the two checks that only knew YouTube (their names were generated).
  for c in select conname from pg_constraint
    where conrelid = 'public.media_items'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) ~ 'video_provider = ' or pg_get_constraintdef(oid) ~ 'video_id IS NOT NULL')
      and conname not like 'media_items_p6_%' loop
    execute format('alter table public.media_items drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.media_items
  add constraint media_items_p6_provider check (video_provider in ('youtube', 'upload')),
  add constraint media_items_p6_video check (kind <> 'VIDEO' or video_id is not null or video_file is not null or status in ('DRAFT', 'REJECTED', 'REMOVED')),
  add constraint media_items_p6_publisher check (publisher = 'PLATFORM' or team_id is not null);
create index if not exists media_items_team_ids_idx on public.media_items using gin (team_ids);
grant select (publisher, team_ids, public_video) on public.media_items to anon, authenticated;

-- ── Storage ──────────────────────────────────────────────────────────────────
-- Private originals: MP4 only, 50 MB (the default project-wide limit).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media-videos', 'media-videos', false, 52428800, array['video/mp4'])
on conflict (id) do nothing;
-- The public bucket now also holds published videos. Clients still cannot write to it.
update storage.buckets set file_size_limit = 52428800, allowed_mime_types = array['image/jpeg', 'image/webp', 'video/mp4'] where id = 'media-public';

-- Path: admin/<uploader uuid>/<content hash>.mp4, at most 30 files a day each.
create or replace function private.media_can_upload_video(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_name !~ '^admin/[0-9a-f-]{36}/[0-9a-f]{16,64}\.mp4$' or split_part(p_name, '/', 2) <> auth.uid()::text then
    return false;
  end if;
  if not private.has_role('ADMIN') then return false; end if;
  return (select count(*) from storage.objects o where o.bucket_id = 'media-videos' and o.owner_id = auth.uid()::text
          and o.created_at > now() - interval '1 day') < 30;
end $$;
revoke all on function private.media_can_upload_video(text) from public, anon;
grant execute on function private.media_can_upload_video(text) to authenticated;

drop policy if exists "admins upload videos to their folder" on storage.objects;
create policy "admins upload videos to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media-videos' and private.media_can_upload_video(name));
drop policy if exists "admins read uploaded videos" on storage.objects;
create policy "admins read uploaded videos" on storage.objects for select to authenticated
  using (bucket_id = 'media-videos' and private.has_role('ADMIN'));

-- ── Helpers ──────────────────────────────────────────────────────────────────
create or replace function private.media_clean_video(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_path text := p->>'path'; v_dur numeric := (p->>'duration')::numeric; w int := (p->>'width')::int; h int := (p->>'height')::int; v_size bigint;
begin
  if v_path is null or v_path !~ '^admin/[0-9a-f-]{36}/[0-9a-f]{16,64}\.mp4$' then
    raise exception 'The video is not in the right upload folder. Upload it again.' using errcode = 'EK422';
  end if;
  select coalesce((o.metadata->>'size')::bigint, 0) into v_size from storage.objects o where o.bucket_id = 'media-videos' and o.name = v_path;
  if not found then raise exception 'The video upload did not finish. Upload it again.' using errcode = 'EK422'; end if;
  if v_dur is null or v_dur <= 0 or v_dur > 181 then
    raise exception 'Uploaded videos can be up to 3 minutes. Use YouTube for longer ones.' using errcode = 'EK422';
  end if;
  if w is null or h is null or w < 1 or h < 1 or w > 8000 or h > 8000 then
    raise exception 'The video has invalid dimensions' using errcode = 'EK422';
  end if;
  return jsonb_build_object('path', v_path, 'duration', round(v_dur, 1), 'width', w, 'height', h, 'size', v_size);
end $$;

-- The private file, as a list to delete, unless another item still uses it.
create or replace function private.media_video_unused(p_path text, p_item uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when p_path is null or exists (select 1 from public.media_items i where i.id <> p_item and i.video_file->>'path' = p_path)
    then '[]'::jsonb else jsonb_build_array(p_path) end;
$$;
revoke all on function private.media_clean_video(jsonb), private.media_video_unused(text, uuid) from public, anon;

-- ── Existing functions, extended ─────────────────────────────────────────────
create or replace function public.media_save(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean; v_id uuid := nullif(p->>'id', '')::uuid; cur public.media_items; v_kind text; v_team uuid; v_match uuid; v_comp uuid;
  v_players uuid[]; v_photos jsonb; v_submit boolean := coalesce((p->>'submit')::boolean, false); v_rights boolean := coalesce((p->>'rights')::boolean, false);
  v_consent text := nullif(p->>'consent', ''); v_title text := left(btrim(coalesce(p->>'title', '')), 140);
  v_desc text := left(btrim(coalesce(p->>'description', '')), 2000); v_body text := left(btrim(coalesce(p->>'body', '')), 20000);
  v_category text := coalesce(nullif(p->>'category', ''), 'OTHER'); v_video text := nullif(p->>'video_id', '');
  v_owner uuid; m public.matches; v_new_status text;
  v_publisher text; v_tags uuid[]; v_file jsonb; v_provider text;
begin
  perform private.require_media();
  v_admin := private.has_role('ADMIN');
  v_kind := p->>'kind';
  if v_kind not in ('PHOTOS', 'VIDEO', 'STORY') then
    raise exception 'Choose photos, video or story' using errcode = 'EK422';
  end if;
  v_team := nullif(p->>'team_id', '')::uuid;
  v_match := nullif(p->>'match_id', '')::uuid;
  v_comp := nullif(p->>'competition_id', '')::uuid;

  if v_id is not null then
    select * into cur from public.media_items where id = v_id for update;
    if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
    if not v_admin then
      if cur.created_by <> auth.uid() then raise exception 'You can only edit your own submissions' using errcode = 'EK403'; end if;
      if cur.status not in ('DRAFT', 'CHANGES_REQUESTED') then
        raise exception 'This submission is with the editors and cannot be changed now' using errcode = 'EK409';
      end if;
    elsif cur.status in ('REMOVED', 'REJECTED') then
      raise exception 'Restore is not supported: create a new item' using errcode = 'EK409';
    end if;
    if cur.kind <> v_kind then raise exception 'The type of a submission cannot change' using errcode = 'EK422'; end if;
    v_owner := cur.created_by;
  else
    v_owner := auth.uid();
    if not v_admin then
      if (select count(*) from public.media_items where created_by = auth.uid() and status = 'DRAFT') >= 50 then
        raise exception 'You have 50 drafts. Submit or delete some first.' using errcode = 'EK429';
      end if;
    end if;
  end if;

  -- Publishing identity. Only administrators speak for the platform; whatever a
  -- representative sends, their item belongs to their team.
  if not v_admin then
    if coalesce(nullif(p->>'publisher', ''), 'TEAM') <> 'TEAM' then
      raise exception 'Only administrators can post as EKSU Sports Hub' using errcode = 'EK403';
    end if;
    v_publisher := 'TEAM';
  else
    v_publisher := coalesce(nullif(p->>'publisher', ''), cur.publisher, case when v_team is null then 'PLATFORM' else 'TEAM' end);
    if v_publisher not in ('PLATFORM', 'TEAM') then raise exception 'Choose who is publishing' using errcode = 'EK422'; end if;
    if v_publisher = 'PLATFORM' then v_team := null; end if;
    if v_publisher = 'TEAM' and v_team is null then raise exception 'Choose the team that is publishing' using errcode = 'EK422'; end if;
  end if;

  -- Teams a platform post is about (links only; never shown as the publisher).
  v_tags := coalesce(cur.team_ids, '{}');
  if v_admin and p ? 'team_ids' then
    select coalesce(array_agg(distinct x::uuid), '{}') into v_tags from jsonb_array_elements_text(coalesce(p->'team_ids', '[]'::jsonb)) x;
    if cardinality(v_tags) > 20 then raise exception 'Tag at most 20 teams' using errcode = 'EK422'; end if;
    if exists (select 1 from unnest(v_tags) tid where not exists (select 1 from public.teams t where t.id = tid)) then
      raise exception 'A tagged team was not found' using errcode = 'EK422';
    end if;
  end if;

  -- Team scope: representatives only for their assigned teams.
  if not v_admin and not private.is_media_rep_for(v_team) then
    raise exception 'Choose one of the teams you cover' using errcode = 'EK403';
  end if;
  if v_team is not null and not exists (select 1 from public.teams where id = v_team) then
    raise exception 'Team not found' using errcode = 'EK404';
  end if;
  if v_match is not null then
    select * into m from public.matches where id = v_match;
    if not found then raise exception 'Match not found' using errcode = 'EK404'; end if;
    if v_team is not null and v_team not in (m.home_team_id, m.away_team_id) then
      raise exception 'That match does not involve the selected team' using errcode = 'EK422';
    end if;
    v_comp := m.competition_id;
  end if;
  if v_comp is not null and not exists (select 1 from public.competitions where id = v_comp) then
    raise exception 'Competition not found' using errcode = 'EK404';
  end if;

  select coalesce(array_agg(distinct x::uuid), '{}') into v_players
  from jsonb_array_elements_text(coalesce(p->'player_ids', '[]'::jsonb)) x;
  if cardinality(v_players) > 30 then raise exception 'Tag at most 30 players' using errcode = 'EK422'; end if;
  if cardinality(v_players) > 0 then
    if v_admin then
      if exists (select 1 from unnest(v_players) pid where not exists (select 1 from public.players pl where pl.id = pid)) then
        raise exception 'A tagged player was not found' using errcode = 'EK422';
      end if;
    elsif exists (
      select 1 from unnest(v_players) pid where not exists (
        select 1 from public.squad_players sp join public.squads s on s.id = sp.squad_id
        where sp.player_id = pid and sp.active and s.team_id = v_team)) then
      raise exception 'You can only tag players in your team''s squad' using errcode = 'EK422';
    end if;
  end if;

  if v_category not in ('HIGHLIGHTS', 'INTERVIEW', 'TRAINING', 'BEHIND_THE_SCENES', 'ARRIVALS', 'DOCUMENTARY', 'PROMO',
                        'ANNOUNCEMENT', 'MATCHDAY', 'PORTRAITS', 'TEAM_PHOTO', 'EVENT', 'MATCH_REPORT', 'TEAM_NEWS', 'OTHER') then
    raise exception 'Choose a valid category' using errcode = 'EK422';
  end if;
  if v_video is not null and v_video !~ '^[A-Za-z0-9_-]{11}$' then
    raise exception 'That video link is not a valid YouTube video' using errcode = 'EK422';
  end if;
  -- Uploaded video files: administrators only. Editing other details keeps the file.
  if jsonb_typeof(p->'video_file') = 'object' then
    if not v_admin then raise exception 'Representatives share videos as YouTube links' using errcode = 'EK403'; end if;
    if v_kind <> 'VIDEO' or v_video is not null then raise exception 'Use either an uploaded video or a YouTube link' using errcode = 'EK422'; end if;
    v_file := private.media_clean_video(p->'video_file');
  elsif not (p ? 'video_file') and v_video is null then
    v_file := cur.video_file;
  end if;
  v_provider := case when v_video is not null then 'youtube' when v_file is not null then 'upload' end;
  if cur.status = 'PUBLISHED' and cur.video_file->>'path' is distinct from v_file->>'path' then
    raise exception 'Unpublish this item before changing its video file' using errcode = 'EK409';
  end if;
  if v_consent is not null and v_consent not in ('NO_PEOPLE', 'ADULTS', 'MINORS_GUARDIAN_CONSENT') then
    raise exception 'Choose who appears in the media' using errcode = 'EK422';
  end if;

  v_photos := private.media_clean_photos(p->'photos', v_owner, case when v_admin and v_team is null then null else v_team end);
  if cur.id is not null and cur.status = 'PUBLISHED' and
     (select coalesce(jsonb_agg(x->>'path' order by x->>'path'), '[]') from jsonb_array_elements(v_photos) x) is distinct from
     (select coalesce(jsonb_agg(x->>'path' order by x->>'path'), '[]') from jsonb_array_elements(cur.photos) x) then
    raise exception 'Unpublish this item before adding or removing photos (captions can be edited)' using errcode = 'EK409';
  end if;

  v_new_status := coalesce(cur.status, 'DRAFT');
  if v_submit then
    if v_title = '' then raise exception 'Add a title' using errcode = 'EK422'; end if;
    if v_kind = 'PHOTOS' and jsonb_array_length(v_photos) = 0 then raise exception 'Add at least one photo' using errcode = 'EK422'; end if;
    if v_kind = 'VIDEO' and v_provider is null then raise exception 'Add the video' using errcode = 'EK422'; end if;
    if v_kind = 'STORY' and char_length(v_body) < 40 and jsonb_array_length(v_photos) = 0 then
      raise exception 'Add your notes (at least a few sentences) or photos' using errcode = 'EK422';
    end if;
    if v_kind in ('PHOTOS', 'VIDEO') and v_consent is null then
      raise exception 'Say who appears in the media (consent)' using errcode = 'EK422';
    end if;
    if not v_rights then
      raise exception 'Confirm you have the right to share this media' using errcode = 'EK422';
    end if;
    if not v_admin and (select count(*) from public.media_items where created_by = auth.uid() and submitted_at > now() - interval '1 day') >= 25 then
      raise exception 'Daily limit reached (25 submissions). Try again tomorrow.' using errcode = 'EK429';
    end if;
    if v_new_status in ('DRAFT', 'CHANGES_REQUESTED') then v_new_status := 'SUBMITTED'; end if;
  end if;

  if cur.id is null then
    insert into public.media_items (kind, status, category, title, description, body, team_id, match_id, competition_id, player_ids,
      video_provider, video_id, video_channel, video_channel_url, photos, credit, rights_confirmed_at, people_consent, created_by, submitted_at,
      publisher, team_ids, video_file)
    values (v_kind, v_new_status, v_category, v_title, v_desc, v_body, v_team, v_match, v_comp, v_players,
      v_provider, v_video, left(nullif(p->>'video_channel', ''), 200), left(nullif(p->>'video_channel_url', ''), 300),
      v_photos, left(btrim(coalesce(p->>'credit', '')), 120), case when v_rights then now() end, v_consent, auth.uid(),
      case when v_new_status = 'SUBMITTED' then now() end, v_publisher, v_tags, v_file)
    returning id into v_id;
    perform private.media_log(v_id, 'CREATED', null);
  else
    update public.media_items set
      category = v_category, title = v_title, description = v_desc, body = v_body, team_id = v_team, match_id = v_match,
      competition_id = v_comp, player_ids = v_players,
      video_provider = v_provider, video_id = v_video, video_file = v_file, publisher = v_publisher, team_ids = v_tags,
      video_channel = case when v_video is distinct from cur.video_id then left(nullif(p->>'video_channel', ''), 200) else coalesce(left(nullif(p->>'video_channel', ''), 200), cur.video_channel) end,
      video_channel_url = case when v_video is distinct from cur.video_id then left(nullif(p->>'video_channel_url', ''), 300) else coalesce(left(nullif(p->>'video_channel_url', ''), 300), cur.video_channel_url) end,
      photos = v_photos,
      -- Published copies keep their files; only alt text / captions follow edits.
      public_photos = case when cur.status = 'PUBLISHED' then (
        select coalesce(jsonb_agg(case when n.np is null then pp
                 else (pp - 'alt' - 'caption') || jsonb_strip_nulls(jsonb_build_object('alt', n.np->>'alt', 'caption', n.np->>'caption')) end
               order by o), '[]'::jsonb)
        from jsonb_array_elements(cur.public_photos) with ordinality as a(pp, o)
        left join lateral (select x as np from jsonb_array_elements(v_photos) x where x->>'path' = a.pp->>'source' limit 1) n on true)
        else cur.public_photos end,
      credit = left(btrim(coalesce(p->>'credit', '')), 120),
      rights_confirmed_at = case when v_rights then coalesce(cur.rights_confirmed_at, now()) else cur.rights_confirmed_at end,
      people_consent = coalesce(v_consent, cur.people_consent),
      status = v_new_status,
      submitted_at = case when v_new_status = 'SUBMITTED' and cur.status <> 'SUBMITTED' then now() else cur.submitted_at end,
      updated_at = now()
    where id = v_id;
    if v_new_status = 'SUBMITTED' and cur.status <> 'SUBMITTED' then
      perform private.media_log(v_id, case when cur.status = 'CHANGES_REQUESTED' then 'RESUBMITTED' else 'SUBMITTED' end, null);
    elsif v_admin and cur.created_by <> auth.uid() then
      perform private.media_log(v_id, 'EDITED_BY_EDITOR', null);
    end if;
  end if;
  if cur.id is null and v_new_status = 'SUBMITTED' then perform private.media_log(v_id, 'SUBMITTED', null); end if;
  return v_id;
end $$;

create or replace function public.media_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur public.media_items; v_paths jsonb; v_videos jsonb;
begin
  perform private.require_media();
  select * into cur from public.media_items where id = p_id for update;
  if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
  if private.has_role('ADMIN') then
    if cur.status = 'PUBLISHED' then raise exception 'Remove it from the site first' using errcode = 'EK409'; end if;
  elsif cur.created_by <> auth.uid() or cur.status <> 'DRAFT' then
    raise exception 'Only your own drafts can be deleted' using errcode = 'EK403';
  end if;
  select coalesce(jsonb_agg(x->>'path') || jsonb_agg(x->>'thumb'), '[]') into v_paths from jsonb_array_elements(cur.photos) x;
  v_videos := private.media_video_unused(cur.video_file->>'path', p_id);
  perform private.audit('MEDIA_DELETED', 'media_item', p_id, null, null, to_jsonb(cur), null);
  delete from public.media_items where id = p_id;
  return jsonb_build_object('paths', v_paths, 'videos', v_videos, 'public', (select coalesce(jsonb_agg(x->>'path'), '[]') from jsonb_array_elements(cur.public_photos) x));
end $$;

create or replace function public.admin_media_list(p_status text, p_limit integer, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.media_items group by status
                union all select 'OFFICIAL', count(*) from public.media_items where publisher = 'PLATFORM' and status <> 'REMOVED'
                union all select 'OFFICIAL_VIDEOS', count(*) from public.media_items where publisher = 'PLATFORM' and kind = 'VIDEO' and status <> 'REMOVED') c),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'status', i.status, 'title', i.title, 'category', i.category,
                'team_name', (select t.short_name from public.teams t where t.id = i.team_id),
                'created_by_name', (select p.display_name from public.profiles p where p.id = i.created_by),
                'updated_at', i.updated_at, 'submitted_at', i.submitted_at, 'published_at', i.published_at, 'slug', i.slug,
                'photos', jsonb_array_length(i.photos), 'cover', i.photos->0->>'thumb', 'video_id', i.video_id, 'publisher', i.publisher, 'video_provider', i.video_provider,
                'news_post_id', i.news_post_id) order by coalesce(i.submitted_at, i.updated_at) desc), '[]')
              from (select * from public.media_items
                    where (p_status is null or p_status = '' or status = p_status
                           or (p_status = 'INBOX' and status in ('SUBMITTED', 'UNDER_REVIEW'))
                           or (p_status = 'OFFICIAL' and publisher = 'PLATFORM' and status <> 'REMOVED')
                           or (p_status = 'OFFICIAL_VIDEOS' and publisher = 'PLATFORM' and kind = 'VIDEO' and status <> 'REMOVED'))
                    order by coalesce(submitted_at, updated_at) desc
                    limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) i));
end $$;

create or replace function public.admin_media_review(p_id uuid, p_action text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur public.media_items; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_to text; v_public jsonb := '[]'::jsonb;
begin
  perform private.require_admin();
  select * into cur from public.media_items where id = p_id for update;
  if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
  v_to := case p_action
    when 'START_REVIEW' then case when cur.status = 'SUBMITTED' then 'UNDER_REVIEW' end
    when 'REQUEST_CHANGES' then case when cur.status in ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED') then 'CHANGES_REQUESTED' end
    when 'APPROVE' then case when cur.status in ('SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'DRAFT') then 'APPROVED' end
    when 'REJECT' then case when cur.status in ('SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED') then 'REJECTED' end
    when 'REMOVE' then case when cur.status = 'PUBLISHED' then 'REMOVED' end
    when 'UNPUBLISH' then case when cur.status = 'PUBLISHED' then 'APPROVED' end
  end;
  if v_to is null then
    raise exception 'Cannot % a % item', lower(replace(coalesce(p_action, '?'), '_', ' ')), lower(cur.status) using errcode = 'EK409';
  end if;
  if p_action in ('REQUEST_CHANGES', 'REJECT', 'REMOVE') and v_note is null then
    raise exception 'Add a note for the contributor' using errcode = 'EK422';
  end if;
  if cur.status = 'PUBLISHED' then v_public := cur.public_photos; end if;
  update public.media_items set
    status = v_to,
    feedback = case when p_action in ('REQUEST_CHANGES', 'REJECT', 'REMOVE') then v_note else feedback end,
    reviewed_by = auth.uid(), reviewed_at = now(),
    approved_by = case when v_to = 'APPROVED' and p_action = 'APPROVE' then auth.uid() else approved_by end,
    approved_at = case when v_to = 'APPROVED' and p_action = 'APPROVE' then now() else approved_at end,
    removed_by = case when p_action in ('REMOVE', 'UNPUBLISH') then auth.uid() else removed_by end,
    removed_at = case when p_action in ('REMOVE', 'UNPUBLISH') then now() else removed_at end,
    public_photos = case when cur.status = 'PUBLISHED' then '[]'::jsonb else public_photos end,
    public_video = case when cur.status = 'PUBLISHED' then null else public_video end,
    featured = case when cur.status = 'PUBLISHED' then false else featured end,
    updated_at = now()
  where id = p_id;
  perform private.media_log(p_id, p_action, v_note);
  perform private.audit('MEDIA_' || p_action, 'media_item', p_id, cur.match_id, null,
    jsonb_build_object('status', cur.status), jsonb_build_object('status', v_to, 'detail', v_note));
  -- Paths of the public copies the server should now delete.
  return jsonb_build_object('status', v_to, 'public_video', cur.public_video->>'path', 'public', (select coalesce(jsonb_agg(x->>'path'), '[]') from jsonb_array_elements(v_public) x));
end $$;

-- One more argument (the public video copy); the old version is replaced, not overloaded.
drop function if exists public.admin_media_publish(uuid, text, jsonb, boolean);
create or replace function public.admin_media_publish(p_id uuid, p_slug text, p_public_photos jsonb, p_featured boolean, p_public_video text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare cur public.media_items;
begin
  perform private.require_admin();
  select * into cur from public.media_items where id = p_id for update;
  if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
  if cur.status = 'PUBLISHED' then raise exception 'Already published' using errcode = 'EK409'; end if;
  if cur.status not in ('APPROVED', 'SUBMITTED', 'UNDER_REVIEW', 'DRAFT') then
    raise exception 'Cannot publish a % item', lower(cur.status) using errcode = 'EK409';
  end if;
  if cur.kind = 'STORY' then raise exception 'Stories are published through the newsroom' using errcode = 'EK422'; end if;
  if btrim(cur.title) = '' then raise exception 'Add a title first' using errcode = 'EK422'; end if;
  if cur.kind = 'PHOTOS' and jsonb_array_length(coalesce(p_public_photos, '[]')) = 0 then raise exception 'No photos to publish' using errcode = 'EK422'; end if;
  if cur.kind = 'VIDEO' and exists (select 1 from public.media_items where video_id = cur.video_id and status = 'PUBLISHED') then
    raise exception 'This video is already published on the site' using errcode = 'EK409';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_public_photos, '[]')) x where (x->>'path') !~ ('^items/' || p_id::text || '/[0-9a-f]{16,64}(-t)?\.(jpg|webp)$')) then
    raise exception 'Invalid published photo path' using errcode = 'EK422';
  end if;
  -- An uploaded video goes live as the public copy the server just made, with its cover image.
  if cur.video_provider = 'upload' then
    if p_public_video is distinct from ('items/' || p_id::text || '/' || regexp_replace(cur.video_file->>'path', '^.*/', '')) then
      raise exception 'The video file was not copied for publishing. Try again.' using errcode = 'EK422';
    end if;
    if jsonb_array_length(coalesce(p_public_photos, '[]')) = 0 then raise exception 'Add a cover image for the video' using errcode = 'EK422'; end if;
  end if;
  if p_featured then update public.media_items set featured = false where featured and status = 'PUBLISHED'; end if;
  update public.media_items set status = 'PUBLISHED',
    slug = coalesce(slug, p_slug), public_photos = coalesce(p_public_photos, '[]'),
    public_video = case when cur.video_provider = 'upload' then (cur.video_file - 'path') || jsonb_build_object('path', p_public_video) end, featured = coalesce(p_featured, false),
    approved_by = coalesce(approved_by, auth.uid()), approved_at = coalesce(approved_at, now()),
    published_by = auth.uid(), published_at = now(), removed_at = null, removed_by = null, updated_at = now()
  where id = p_id;
  perform private.media_log(p_id, 'PUBLISHED', null);
  perform private.audit('MEDIA_PUBLISHED', 'media_item', p_id, cur.match_id, null, jsonb_build_object('status', cur.status),
    jsonb_build_object('status', 'PUBLISHED', 'slug', coalesce(cur.slug, p_slug)));
end $$;

create or replace function public.admin_media_purge(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur public.media_items; v_paths jsonb;
begin
  perform private.require_admin();
  select * into cur from public.media_items where id = p_id for update;
  if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
  if cur.status not in ('REJECTED', 'REMOVED') then raise exception 'Only rejected or removed items can be purged' using errcode = 'EK409'; end if;
  select coalesce(jsonb_agg(x->>'path') || jsonb_agg(x->>'thumb'), '[]') into v_paths from jsonb_array_elements(cur.photos) x;
  update public.media_items set photos = '[]', video_file = null, updated_at = now() where id = p_id;
  perform private.media_log(p_id, 'FILES_DELETED', null);
  return jsonb_build_object('paths', v_paths, 'videos', private.media_video_unused(cur.video_file->>'path', p_id));
end $$;

-- ── Official posts: save + publish (or update a live post) atomically ────────
create or replace function public.admin_media_post(p jsonb, p_slug text, p_public_photos jsonb, p_public_video text, p_featured boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p->>'id', '')::uuid; cur public.media_items; v_new public.media_items;
begin
  perform private.require_admin();
  select * into cur from public.media_items where id = v_id for update;
  if not found then raise exception 'Post not found' using errcode = 'EK404'; end if;
  if cur.status = 'PUBLISHED' then
    update public.media_items set status = 'APPROVED', public_photos = '[]', public_video = null where id = v_id;
  end if;
  perform public.media_save(p || '{"submit": true}'::jsonb);
  perform public.admin_media_publish(v_id, p_slug, p_public_photos, p_featured, p_public_video);
  -- Editing a live post keeps its original date.
  if cur.status = 'PUBLISHED' then
    update public.media_items set published_at = cur.published_at, published_by = cur.published_by where id = v_id;
  end if;
  select * into v_new from public.media_items where id = v_id;
  -- Files the previous version used and this one does not.
  return jsonb_build_object('slug', v_new.slug,
    'public', (select coalesce(jsonb_agg(x->>'path'), '[]') from jsonb_array_elements(cur.public_photos) x
               where not exists (select 1 from jsonb_array_elements(v_new.public_photos) y where y->>'path' = x->>'path')),
    'public_video', case when cur.public_video->>'path' is distinct from v_new.public_video->>'path' then cur.public_video->>'path' end,
    'videos', case when cur.video_file->>'path' is distinct from v_new.video_file->>'path' then private.media_video_unused(cur.video_file->>'path', v_id) else '[]'::jsonb end);
end $$;

-- Uploaded videos that never became part of an item (older than 2 days).
create or replace function public.admin_media_video_orphans()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(o.name), '[]') from (
    select o.name from storage.objects o where o.bucket_id = 'media-videos' and o.created_at < now() - interval '2 days'
      and not exists (select 1 from public.media_items i where i.video_file->>'path' = o.name) limit 200) o);
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.media_save(jsonb)', 'public.media_delete(uuid)', 'public.admin_media_list(text, integer, integer)',
    'public.admin_media_review(uuid, text, text)', 'public.admin_media_publish(uuid, text, jsonb, boolean, text)', 'public.admin_media_purge(uuid)',
    'public.admin_media_post(jsonb, text, jsonb, text, boolean)', 'public.admin_media_video_orphans()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
