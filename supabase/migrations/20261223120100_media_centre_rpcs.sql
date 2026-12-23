-- Phase 3 Media Centre: contributor and editorial RPCs (see 20261223120000_media_centre.sql).

-- ── Contributor + admin: create / update / submit ───────────────────────────
create or replace function public.media_save(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean; v_id uuid := nullif(p->>'id', '')::uuid; cur public.media_items; v_kind text; v_team uuid; v_match uuid; v_comp uuid;
  v_players uuid[]; v_photos jsonb; v_submit boolean := coalesce((p->>'submit')::boolean, false); v_rights boolean := coalesce((p->>'rights')::boolean, false);
  v_consent text := nullif(p->>'consent', ''); v_title text := left(btrim(coalesce(p->>'title', '')), 140);
  v_desc text := left(btrim(coalesce(p->>'description', '')), 2000); v_body text := left(btrim(coalesce(p->>'body', '')), 20000);
  v_category text := coalesce(nullif(p->>'category', ''), 'OTHER'); v_video text := nullif(p->>'video_id', '');
  v_owner uuid; m public.matches; v_new_status text;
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
    if v_kind = 'VIDEO' and v_video is null then raise exception 'Add the YouTube link' using errcode = 'EK422'; end if;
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
      video_provider, video_id, video_channel, video_channel_url, photos, credit, rights_confirmed_at, people_consent, created_by, submitted_at)
    values (v_kind, v_new_status, v_category, v_title, v_desc, v_body, v_team, v_match, v_comp, v_players,
      case when v_video is not null then 'youtube' end, v_video, left(nullif(p->>'video_channel', ''), 200), left(nullif(p->>'video_channel_url', ''), 300),
      v_photos, left(btrim(coalesce(p->>'credit', '')), 120), case when v_rights then now() end, v_consent, auth.uid(),
      case when v_new_status = 'SUBMITTED' then now() end)
    returning id into v_id;
    perform private.media_log(v_id, 'CREATED', null);
  else
    update public.media_items set
      category = v_category, title = v_title, description = v_desc, body = v_body, team_id = v_team, match_id = v_match,
      competition_id = v_comp, player_ids = v_players,
      video_provider = case when v_video is not null then 'youtube' end, video_id = v_video,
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

-- Delete a draft (own draft for representatives; any unpublished item for
-- admins). Returns the storage paths so the server can delete the files.
create or replace function public.media_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur public.media_items; v_paths jsonb;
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
  perform private.audit('MEDIA_DELETED', 'media_item', p_id, null, null, to_jsonb(cur), null);
  delete from public.media_items where id = p_id;
  return jsonb_build_object('paths', v_paths, 'public', (select coalesce(jsonb_agg(x->>'path'), '[]') from jsonb_array_elements(cur.public_photos) x));
end $$;

-- ── Contributor reads ────────────────────────────────────────────────────────
create or replace function public.media_rep_context()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_teams uuid[];
begin
  perform private.require_media();
  if private.has_role('ADMIN') then
    select array_agg(id) into v_teams from public.teams where active;
  else
    select coalesce(array_agg(team_id), '{}') into v_teams from public.media_rep_teams where user_id = auth.uid() and revoked_at is null;
  end if;
  return jsonb_build_object(
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'short_name', t.short_name, 'crest_path', t.crest_path) order by t.name), '[]')
              from public.teams t where t.id = any(v_teams)),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'home_team_id', m.home_team_id, 'away_team_id', m.away_team_id,
                  'label', h.short_name || ' v ' || a.short_name, 'competition', c.short_name, 'competition_id', m.competition_id,
                  'scheduled_at', m.scheduled_at, 'status', m.status) order by m.scheduled_at desc), '[]')
              from public.matches m join public.teams h on h.id = m.home_team_id join public.teams a on a.id = m.away_team_id
              join public.competitions c on c.id = m.competition_id
              where (m.home_team_id = any(v_teams) or m.away_team_id = any(v_teams)) and not m.is_demo
                and m.scheduled_at between now() - interval '120 days' and now() + interval '30 days'),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', x.player_id, 'name', x.display_name, 'team_id', x.team_id, 'shirt', x.shirt_number) order by x.team_id, x.shirt_number), '[]')
              from (select distinct on (sp.player_id, s.team_id) sp.player_id, pl.display_name, s.team_id, sp.shirt_number
                    from public.squad_players sp join public.squads s on s.id = sp.squad_id join public.players pl on pl.id = sp.player_id
                    where sp.active and s.team_id = any(v_teams) and not pl.is_placeholder) x),
    'competitions', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'short_name', c.short_name) order by c.name), '[]')
              from public.competitions c where c.status = 'ACTIVE')
  );
end $$;

create or replace function private.media_item_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(i)
    || jsonb_build_object(
      'team_name', (select t.name from public.teams t where t.id = i.team_id),
      'match_label', (select h.short_name || ' v ' || a.short_name from public.matches m join public.teams h on h.id = m.home_team_id join public.teams a on a.id = m.away_team_id where m.id = i.match_id),
      'competition_name', (select c.name from public.competitions c where c.id = i.competition_id),
      'created_by_name', (select p.display_name from public.profiles p where p.id = i.created_by),
      'approved_by_name', (select p.display_name from public.profiles p where p.id = i.approved_by),
      'published_by_name', (select p.display_name from public.profiles p where p.id = i.published_by),
      'players', (select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'name', pl.display_name)), '[]') from public.players pl where pl.id = any(i.player_ids)),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('action', e.action, 'note', e.note, 'at', e.created_at,
                   'actor', (select p.display_name from public.profiles p where p.id = e.actor_id)) order by e.id), '[]')
                 from public.media_item_events e where e.item_id = i.id))
  from public.media_items i where i.id = p_id;
$$;

create or replace function public.media_get(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cur public.media_items;
begin
  perform private.require_media();
  select * into cur from public.media_items where id = p_id;
  if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
  if not private.has_role('ADMIN') and cur.created_by <> auth.uid() then
    raise exception 'Submission not found' using errcode = 'EK404';
  end if;
  return private.media_item_json(p_id);
end $$;

create or replace function public.media_my_items()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_media();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'status', i.status, 'title', i.title,
            'team_id', i.team_id, 'updated_at', i.updated_at, 'submitted_at', i.submitted_at, 'published_at', i.published_at,
            'slug', i.slug, 'feedback', i.feedback, 'photos', jsonb_array_length(i.photos),
            'cover', i.photos->0->>'thumb', 'video_id', i.video_id) order by i.updated_at desc), '[]')
          from (select * from public.media_items where created_by = auth.uid() order by updated_at desc limit 200) i);
end $$;

-- ── Editorial (ADMIN) ────────────────────────────────────────────────────────
create or replace function public.admin_media_list(p_status text, p_limit integer, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.media_items group by status) c),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'status', i.status, 'title', i.title, 'category', i.category,
                'team_name', (select t.short_name from public.teams t where t.id = i.team_id),
                'created_by_name', (select p.display_name from public.profiles p where p.id = i.created_by),
                'updated_at', i.updated_at, 'submitted_at', i.submitted_at, 'published_at', i.published_at, 'slug', i.slug,
                'photos', jsonb_array_length(i.photos), 'cover', i.photos->0->>'thumb', 'video_id', i.video_id,
                'news_post_id', i.news_post_id) order by coalesce(i.submitted_at, i.updated_at) desc), '[]')
              from (select * from public.media_items
                    where (p_status is null or p_status = '' or status = p_status
                           or (p_status = 'INBOX' and status in ('SUBMITTED', 'UNDER_REVIEW')))
                    order by coalesce(submitted_at, updated_at) desc
                    limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) i));
end $$;

/*
 * Editorial decisions. PUBLISH is separate (admin_media_publish) because the
 * server copies the files to the public bucket first.
 */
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
    featured = case when cur.status = 'PUBLISHED' then false else featured end,
    updated_at = now()
  where id = p_id;
  perform private.media_log(p_id, p_action, v_note);
  perform private.audit('MEDIA_' || p_action, 'media_item', p_id, cur.match_id, null,
    jsonb_build_object('status', cur.status), jsonb_build_object('status', v_to, 'detail', v_note));
  -- Paths of the public copies the server should now delete.
  return jsonb_build_object('status', v_to, 'public', (select coalesce(jsonb_agg(x->>'path'), '[]') from jsonb_array_elements(v_public) x));
end $$;

create or replace function public.admin_media_publish(p_id uuid, p_slug text, p_public_photos jsonb, p_featured boolean)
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
  if p_featured then update public.media_items set featured = false where featured and status = 'PUBLISHED'; end if;
  update public.media_items set status = 'PUBLISHED',
    slug = coalesce(slug, p_slug), public_photos = coalesce(p_public_photos, '[]'), featured = coalesce(p_featured, false),
    approved_by = coalesce(approved_by, auth.uid()), approved_at = coalesce(approved_at, now()),
    published_by = auth.uid(), published_at = now(), removed_at = null, removed_by = null, updated_at = now()
  where id = p_id;
  perform private.media_log(p_id, 'PUBLISHED', null);
  perform private.audit('MEDIA_PUBLISHED', 'media_item', p_id, cur.match_id, null, jsonb_build_object('status', cur.status),
    jsonb_build_object('status', 'PUBLISHED', 'slug', coalesce(cur.slug, p_slug)));
end $$;

-- Free the storage of rejected / removed items (record and history are kept).
create or replace function public.admin_media_purge(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur public.media_items; v_paths jsonb;
begin
  perform private.require_admin();
  select * into cur from public.media_items where id = p_id for update;
  if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
  if cur.status not in ('REJECTED', 'REMOVED') then raise exception 'Only rejected or removed items can be purged' using errcode = 'EK409'; end if;
  select coalesce(jsonb_agg(x->>'path') || jsonb_agg(x->>'thumb'), '[]') into v_paths from jsonb_array_elements(cur.photos) x;
  update public.media_items set photos = '[]', updated_at = now() where id = p_id;
  perform private.media_log(p_id, 'FILES_DELETED', null);
  return jsonb_build_object('paths', v_paths);
end $$;

-- Uploads that never became part of an item (older than 2 days).
create or replace function public.admin_media_orphans()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(o.name), '[]') from (
    select o.name from storage.objects o
    where o.bucket_id = 'media-uploads' and o.created_at < now() - interval '2 days'
      and not exists (select 1 from public.media_items i, jsonb_array_elements(i.photos) x
                      where x->>'path' = o.name or x->>'thumb' = o.name)
    limit 500) o);
end $$;

-- Story / photo notes → newsroom draft (news_posts), credited to the contributor.
create or replace function public.admin_media_to_news(p_id uuid, p_slug text, p_images jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cur public.media_items; v_post uuid; v_credit text;
begin
  perform private.require_admin();
  select * into cur from public.media_items where id = p_id for update;
  if not found then raise exception 'Submission not found' using errcode = 'EK404'; end if;
  if cur.news_post_id is not null then raise exception 'Already sent to the newsroom' using errcode = 'EK409'; end if;
  if cur.status in ('REJECTED', 'REMOVED', 'DRAFT') then raise exception 'Approve the submission first' using errcode = 'EK409'; end if;
  v_credit := left(btrim(coalesce(nullif(cur.credit, ''), (select display_name from public.profiles where id = cur.created_by), '')
    || coalesce(' (' || (select t.short_name from public.teams t where t.id = cur.team_id) || ' media)', '')), 160);
  insert into public.news_posts (slug, title, summary, body, status, match_id, created_by, category, kind, images, team_ids, competition_id, player_ids, credit)
  values (p_slug, case when char_length(btrim(cur.title)) >= 3 then btrim(cur.title) else 'Contributor story' end, left(cur.description, 300), cur.body, 'DRAFT', cur.match_id, auth.uid(),
    case when cur.category = 'MATCH_REPORT' or cur.match_id is not null then 'MATCH_REPORT' else 'TEAM_UPDATE' end, 'report',
    coalesce(p_images, '[]'), case when cur.team_id is null then '{}' else array[cur.team_id] end, cur.competition_id, cur.player_ids[1:20], v_credit)
  returning id into v_post;
  update public.media_items set news_post_id = v_post,
    status = case when status in ('SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED') then 'APPROVED' else status end,
    approved_by = coalesce(approved_by, auth.uid()), approved_at = coalesce(approved_at, now()), updated_at = now()
  where id = p_id;
  perform private.media_log(p_id, 'SENT_TO_NEWSROOM', null);
  perform private.audit('MEDIA_TO_NEWS', 'media_item', p_id, cur.match_id, null, null, jsonb_build_object('news_post_id', v_post));
  return v_post;
end $$;

-- ── Representatives (ADMIN) ──────────────────────────────────────────────────
create or replace function public.admin_media_assign(p_user uuid, p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'User not found' using errcode = 'EK404'; end if;
  if not exists (select 1 from public.teams where id = p_team) then raise exception 'Team not found' using errcode = 'EK404'; end if;
  perform public.admin_grant_role(p_user, 'MEDIA');
  insert into public.media_rep_teams (user_id, team_id, assigned_by) values (p_user, p_team, auth.uid())
  on conflict (user_id, team_id) do update set revoked_at = null, revoked_by = null, assigned_by = auth.uid(), assigned_at = now()
    where public.media_rep_teams.revoked_at is not null;
  perform private.audit('MEDIA_REP_ASSIGNED', 'profile', p_user, null, null, null, jsonb_build_object('team_id', p_team));
end $$;

create or replace function public.admin_media_unassign(p_user uuid, p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.media_rep_teams set revoked_at = now(), revoked_by = auth.uid() where user_id = p_user and team_id = p_team and revoked_at is null;
  if found then
    perform private.audit('MEDIA_REP_UNASSIGNED', 'profile', p_user, null, null, jsonb_build_object('team_id', p_team), null);
  end if;
end $$;

create or replace function public.admin_media_reps()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(r order by r->>'name'), '[]') from (
    select jsonb_build_object('user_id', p.id, 'name', p.display_name, 'email', u.email, 'deactivated_at', p.deactivated_at,
      'has_role', exists (select 1 from public.user_roles ur join public.roles ro on ro.id = ur.role_id where ur.user_id = p.id and ro.code = 'MEDIA'),
      'last_sign_in_at', u.last_sign_in_at,
      'teams', (select coalesce(jsonb_agg(jsonb_build_object('team_id', t.team_id, 'name', tm.name, 'assigned_at', t.assigned_at) order by tm.name), '[]')
                from public.media_rep_teams t join public.teams tm on tm.id = t.team_id where t.user_id = p.id and t.revoked_at is null),
      'counts', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.media_items where created_by = p.id group by status) c)) r
    from public.profiles p join auth.users u on u.id = p.id
    where exists (select 1 from public.user_roles ur join public.roles ro on ro.id = ur.role_id where ur.user_id = p.id and ro.code = 'MEDIA')
       or exists (select 1 from public.media_rep_teams t where t.user_id = p.id)) x(r));
end $$;

-- ── Grants ───────────────────────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.media_save(jsonb)', 'public.media_delete(uuid)', 'public.media_rep_context()', 'public.media_get(uuid)', 'public.media_my_items()',
    'public.admin_media_list(text, integer, integer)', 'public.admin_media_review(uuid, text, text)',
    'public.admin_media_publish(uuid, text, jsonb, boolean)', 'public.admin_media_purge(uuid)', 'public.admin_media_orphans()',
    'public.admin_media_to_news(uuid, text, jsonb)', 'public.admin_media_assign(uuid, uuid)', 'public.admin_media_unassign(uuid, uuid)',
    'public.admin_media_reps()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function private.is_media_rep_for(uuid), private.require_media(), private.media_log(uuid, text, text),
  private.media_can_upload(text), private.media_clean_photos(jsonb, uuid, uuid), private.media_item_json(uuid) from public, anon;
grant execute on function private.media_can_upload(text) to authenticated;
