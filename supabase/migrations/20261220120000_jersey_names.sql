-- Jersey names. Additive only.
--
-- players.display_name stays the player's full name (profile heading, squad lists,
-- search). players.jersey_name is the short name printed on the shirt (shown on the
-- line-up pitch and the profile's shirt). Optional, 1–20 characters.

alter table public.players add column if not exists jersey_name text;
alter table public.players drop constraint if exists players_jersey_name_length;
alter table public.players add constraint players_jersey_name_length
  check (jersey_name is null or char_length(btrim(jersey_name)) between 1 and 20);
comment on column public.players.jersey_name is 'Name printed on the shirt (line-up pitch, profile shirt). display_name is the full name.';

-- Admin: set or clear (empty) a player's jersey name. Audited.
create or replace function public.admin_set_player_jersey_name(p_player_id uuid, p_jersey_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_name text := nullif(btrim(coalesce(p_jersey_name, '')), '');
begin
  perform private.require_admin();
  select to_jsonb(p) into v_before from public.players p where p.id = p_player_id for update;
  if v_before is null then
    raise exception 'Player not found' using errcode = 'EK404';
  end if;
  if v_name is not null and char_length(v_name) > 20 then
    raise exception 'Jersey name: at most 20 characters' using errcode = 'EK422';
  end if;
  update public.players set jersey_name = v_name where id = p_player_id;
  perform private.audit('PLAYER_UPDATED', 'player', p_player_id, null, null, v_before,
    (select to_jsonb(p) from public.players p where p.id = p_player_id));
end $$;
revoke all on function public.admin_set_player_jersey_name(uuid, text) from public, anon;
grant execute on function public.admin_set_player_jersey_name(uuid, text) to authenticated;

-- Public: jersey names of players who already have a public profile (same rule as
-- public squad lists), by team and shirt number in the current season.
create or replace function public.public_jersey_names(p_team_ids uuid[])
returns table (team_id uuid, shirt_number integer, player_id uuid, jersey_name text)
language sql stable security definer set search_path = '' as $$
  select r.team_id, r.shirt_number, r.player_id, btrim(p.jersey_name)
  from private.public_player_roster() r
  join public.players p on p.id = r.player_id
  where r.team_id = any(p_team_ids) and nullif(btrim(p.jersey_name), '') is not null
$$;
revoke all on function public.public_jersey_names(uuid[]) from public;
grant execute on function public.public_jersey_names(uuid[]) to anon, authenticated;
