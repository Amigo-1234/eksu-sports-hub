-- Phase 10. Two additive changes.
--
-- 1. Late results are quiet. Entering the result of a fixture that was due more
--    than 12 hours ago (or postponing or cancelling it) no longer sends fans a
--    "Full time" alert. Matches run live, and results entered on the day, alert
--    exactly as before.
-- 2. Player photo library. One photo per player, only with recorded permission.
--    Private: admins only. Registration photos are not used or copied.

begin;

-- ── 1. Late results are quiet ───────────────────────────────────────────────
create or replace function private.notify_on_match_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    if new.status is distinct from old.status then
      if new.status in ('FT', 'POSTPONED', 'CANCELLED', 'ABANDONED') and old.status = 'SCHEDULED'
         and new.scheduled_at < now() - interval '12 hours' then
        null;  -- an old fixture being brought up to date is not news: alert nobody
      elsif old.status = 'SCHEDULED' and new.status = '1H' then
        perform private.notification_enqueue('KO:' || new.id, new.id, 'KICKOFF');
      elsif new.status = 'HT' and old.status = '1H' then
        perform private.notification_enqueue('HT:' || new.id, new.id, 'HALF_TIME');
      elsif new.status = '2H' and old.status = 'HT' then
        perform private.notification_enqueue('2H:' || new.id, new.id, 'SECOND_HALF');
      elsif new.status = 'FT' then
        perform private.notification_enqueue('FT:' || new.id, new.id, 'FULL_TIME');
      elsif new.status in ('POSTPONED', 'CANCELLED', 'ABANDONED') then
        perform private.notification_enqueue(format('ST:%s:%s:%s', new.status, new.id, floor(extract(epoch from now()))::bigint),
          new.id, new.status::text);
      end if;
      -- Not scheduled any more: a pending reminder must never go out.
      if new.status <> 'SCHEDULED' then
        perform private.cancel_reminders(new.id);
      end if;
    end if;
    -- Kick-off moved: reminders computed for the old time are stale.
    if new.scheduled_at is distinct from old.scheduled_at then
      perform private.cancel_reminders(new.id);
    end if;
  exception when others then
    raise warning 'notify_on_match_status failed for %: %', new.id, sqlerrm;
  end;
  return null;
end $$;

-- ── 2. Player photos ────────────────────────────────────────────────────────
create table if not exists public.player_photos (
  player_id uuid primary key references public.players (id) on delete cascade,
  path text not null unique check (path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{8,40}\.jpg$'),
  -- Who agreed: the player (an adult) or a parent or guardian.
  consent_by text not null check (consent_by in ('PLAYER', 'GUARDIAN')),
  consent_on date not null,
  consent_note text not null check (char_length(btrim(consent_note)) between 3 and 200),
  credit text not null default '' check (char_length(credit) <= 80),
  added_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
alter table public.player_photos enable row level security;
alter table public.player_photos force row level security;
revoke all on public.player_photos from public, anon, authenticated;
grant select on public.player_photos to authenticated;
drop policy if exists "admins read player photos" on public.player_photos;
create policy "admins read player photos" on public.player_photos for select to authenticated using (private.has_role('ADMIN'));
-- No write policy: only the two functions below write here.

-- Private bucket without client policies: only the server reads and writes it,
-- after checking that the caller is an administrator.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Both return the path of the photo that is no longer used, for the server to delete.
create or replace function public.admin_save_player_photo(
  p_player_id uuid, p_path text, p_consent_by text, p_consent_on date, p_consent_note text, p_credit text
) returns text language plpgsql security definer set search_path = '' as $$
declare v_old text; v_note text := btrim(coalesce(p_consent_note, ''));
begin
  perform private.require_admin();
  if not exists (select 1 from public.players where id = p_player_id and not is_placeholder) then
    raise exception 'Player not found' using errcode = 'EK404';
  end if;
  if p_path is null or not starts_with(p_path, p_player_id::text || '/') then
    raise exception 'The photo is in the wrong place. Upload it again.' using errcode = 'EK422';
  end if;
  if p_consent_by is null or p_consent_by not in ('PLAYER', 'GUARDIAN') then
    raise exception 'Say who gave permission' using errcode = 'EK422';
  end if;
  if p_consent_on is null or p_consent_on > (now() at time zone 'Africa/Lagos')::date then
    raise exception 'The permission date cannot be in the future' using errcode = 'EK422';
  end if;
  if char_length(v_note) not between 3 and 200 then
    raise exception 'Say how permission was given (3 to 200 characters)' using errcode = 'EK422';
  end if;
  select path into v_old from public.player_photos where player_id = p_player_id for update;
  insert into public.player_photos (player_id, path, consent_by, consent_on, consent_note, credit, added_by)
  values (p_player_id, p_path, p_consent_by, p_consent_on, v_note, left(btrim(coalesce(p_credit, '')), 80), auth.uid())
  on conflict (player_id) do update set path = excluded.path, consent_by = excluded.consent_by, consent_on = excluded.consent_on,
    consent_note = excluded.consent_note, credit = excluded.credit, added_by = excluded.added_by, created_at = now();
  perform private.audit('PLAYER_PHOTO_SAVED', 'player', p_player_id, null, null, null,
    jsonb_build_object('consent_by', p_consent_by, 'consent_on', p_consent_on, 'detail', v_note));
  return case when v_old is distinct from p_path then v_old end;
end $$;

create or replace function public.admin_remove_player_photo(p_player_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  perform private.require_admin();
  delete from public.player_photos where player_id = p_player_id returning path into v_old;
  if v_old is null then
    raise exception 'This player has no saved photo' using errcode = 'EK404';
  end if;
  perform private.audit('PLAYER_PHOTO_REMOVED', 'player', p_player_id, null, null, null, null);
  return v_old;
end $$;

revoke all on function public.admin_save_player_photo(uuid, text, text, date, text, text), public.admin_remove_player_photo(uuid) from public, anon;
grant execute on function public.admin_save_player_photo(uuid, text, text, date, text, text), public.admin_remove_player_photo(uuid) to authenticated;

commit;
