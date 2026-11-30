-- Team followers (V2 phase 2). Additive only.
--
-- A fan follows a team with the site's light sign-in (site_visitors: a name
-- on the anonymous device cookie). Following is separate from push alerts:
-- it never subscribes anyone to notifications. Nothing personal is public:
-- only the follower COUNT is (public_team_followers). The table has forced
-- RLS and no grants; writes go through service_role functions.

create table if not exists public.team_followers (
  team_id uuid not null references public.teams (id) on delete cascade,
  device_id uuid not null references public.notification_devices (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (team_id, device_id)
);
create index if not exists team_followers_device_idx on public.team_followers (device_id);
alter table public.team_followers enable row level security;
alter table public.team_followers force row level security;
revoke all on public.team_followers from public, anon, authenticated;

-- Public: how many fans follow a team (a number only).
create or replace function public.public_team_followers(p_team_id uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.team_followers f join public.teams t on t.id = f.team_id
  where f.team_id = p_team_id and t.active;
$$;

create or replace function private.follow_state(p_device uuid, p_team uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'signed_in', exists (select 1 from public.site_visitors where device_id = p_device),
    'following', exists (select 1 from public.team_followers where device_id = p_device and team_id = p_team),
    'count', public.public_team_followers(p_team));
$$;

-- Server: this device's state for a team (unknown device → not signed in, not following).
create or replace function public.service_team_follow_state(p_token text, p_team_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d public.notification_devices;
begin
  begin
    d := private.audience_device(p_token);
  exception when others then
    return jsonb_build_object('signed_in', false, 'following', false, 'count', public.public_team_followers(p_team_id));
  end;
  return private.follow_state(d.id, p_team_id);
end $$;

-- Server: follow / unfollow. Needs the light sign-in; idempotent; rate-limited.
create or replace function public.service_team_follow(p_token text, p_team_id uuid, p_follow boolean, p_rate_key text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.notification_devices;
begin
  d := private.audience_device(p_token);
  if not exists (select 1 from public.site_visitors where device_id = d.id) then
    raise exception 'Tell us your name first to follow teams' using errcode = 'EK403';
  end if;
  if not exists (select 1 from public.teams where id = p_team_id and active) then
    raise exception 'Team not found' using errcode = 'EK404';
  end if;
  if not private.rate_hit('team-follow', d.id::text, 30, 600) then
    raise exception 'Too many changes. Try again in a few minutes.' using errcode = 'EK429';
  end if;
  if coalesce(p_follow, true) then
    insert into public.team_followers (team_id, device_id) values (p_team_id, d.id) on conflict do nothing;
  else
    delete from public.team_followers where team_id = p_team_id and device_id = d.id;
  end if;
  return private.follow_state(d.id, p_team_id);
end $$;

-- Server: the teams this device follows (newest first).
create or replace function public.service_followed_teams(p_token text)
returns uuid[] language plpgsql stable security definer set search_path = '' as $$
declare d public.notification_devices;
begin
  begin
    d := private.audience_device(p_token);
  exception when others then
    return '{}';
  end;
  return coalesce((select array_agg(team_id order by created_at desc) from public.team_followers where device_id = d.id), '{}');
end $$;

revoke all on function private.follow_state(uuid, uuid) from public, anon, authenticated;
revoke all on function public.public_team_followers(uuid) from public;
grant execute on function public.public_team_followers(uuid) to anon, authenticated;
revoke all on function
  public.service_team_follow_state(text, uuid), public.service_team_follow(text, uuid, boolean, text), public.service_followed_teams(text)
from public, anon, authenticated;
grant execute on function
  public.service_team_follow_state(text, uuid), public.service_team_follow(text, uuid, boolean, text), public.service_followed_teams(text)
to service_role;
