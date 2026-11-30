-- Assists and match officials (V2). Additive only.
--
-- 1. Assists: a goal's assisting player is stored on the same event
--    (related_player_id, used today only by substitutions). It is named
--    after the goal, like the scorer: the same row is updated (no new event,
--    no notification), revised_seq makes live clients re-fetch it.
-- 2. public_top_assists(competition): identified assisters only.
-- 3. Match officials (referee, assistants…) entered by admins, shown publicly.

-- ── 1. Assists ─────────────────────────────────────────────────────────────
create or replace function private.attribute_assist(p_match_id uuid, p_event_id uuid, p_player_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e public.match_events; v_before jsonb; v_seq bigint; v_lineup uuid;
begin
  select * into e from public.match_events where id = p_event_id and match_id = p_match_id for update;
  if not found then
    raise exception 'Event not found in this match' using errcode = 'EK404';
  end if;
  if e.voided_at is not null then
    raise exception 'That event has been undone' using errcode = 'EK409';
  end if;
  if e.type <> 'GOAL' then
    raise exception 'Assists can only be added to goals from open play' using errcode = 'EK422';
  end if;
  if e.demo_player_id is not null or (e.payload ->> 'demo') = 'true' then
    raise exception 'Demo match events cannot be re-assigned' using errcode = 'EK422';
  end if;
  if p_player_id is not null then
    if p_player_id = e.player_id then
      raise exception 'The scorer cannot assist their own goal' using errcode = 'EK422';
    end if;
    v_lineup := private.confirmed_lineup(p_match_id, e.team_id);
    if v_lineup is not null then
      if not exists (select 1 from public.lineup_players where lineup_id = v_lineup and player_id = p_player_id) then
        raise exception 'That player is not in the team''s line-up for this match' using errcode = 'EK422';
      end if;
    elsif private.shirt_for(p_match_id, e.team_id, p_player_id) is null then
      raise exception 'Player is not in this team''s squad' using errcode = 'EK422';
    end if;
  end if;
  if e.related_player_id is not distinct from p_player_id then
    return to_jsonb(e);
  end if;
  v_before := to_jsonb(e);
  v_seq := private.bump_seq(p_match_id);
  update public.match_events set related_player_id = p_player_id, revised_seq = v_seq where id = p_event_id;
  return v_before;
end $$;

create or replace function public.assign_event_assist(p_match_id uuid, p_intent_id uuid, p_event_id uuid, p_player_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_before jsonb;
begin
  m := private.begin_command(p_match_id, p_intent_id, 'ASSIGN_ASSIST');
  if m.id is null then return private.canonical_state(p_match_id, true); end if;
  perform private.require_status(m, array['1H', 'HT', '2H', 'FT']::public.match_status[], 'Naming an assist');
  perform private.require_control(m);
  v_before := private.attribute_assist(p_match_id, p_event_id, p_player_id);
  perform private.finish_command(p_match_id, p_intent_id, 'ASSIGN_ASSIST', 'EVENT_ASSIST_ASSIGNED', 'match_event', p_event_id, v_before,
    jsonb_build_object('player_id', p_player_id));
  return private.canonical_state(p_match_id);
end $$;

create or replace function public.admin_assign_event_assist(p_match_id uuid, p_event_id uuid, p_player_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_before jsonb;
begin
  perform private.require_admin();
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'A correction reason is required' using errcode = 'EK422';
  end if;
  select * into m from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found' using errcode = 'EK404';
  end if;
  if m.status not in ('1H', 'HT', '2H', 'FT', 'ABANDONED') then
    raise exception 'Events can only be corrected on started matches' using errcode = 'EK409';
  end if;
  v_before := private.attribute_assist(p_match_id, p_event_id, p_player_id);
  perform private.finish_command(p_match_id, gen_random_uuid(), 'ADMIN_ASSIGN_ASSIST', 'EVENT_ASSIST_ASSIGNED', 'match_event', p_event_id, v_before,
    jsonb_build_object('player_id', p_player_id, 'reason', btrim(p_reason)));
  return private.canonical_state(p_match_id);
end $$;

-- A scorer can't be named as their own assister (and vice versa).
create or replace function private.attribute_event(p_match_id uuid, p_event_id uuid, p_player_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e public.match_events; v_before jsonb; v_seq bigint; v_lineup uuid;
begin
  select * into e from public.match_events where id = p_event_id and match_id = p_match_id for update;
  if not found then
    raise exception 'Event not found in this match' using errcode = 'EK404';
  end if;
  if e.voided_at is not null then
    raise exception 'That event has been undone' using errcode = 'EK409';
  end if;
  if not private.attributable_type(e.type) then
    raise exception 'The player of a % cannot be changed here. Undo it and record it again.', lower(replace(e.type, '_', ' '))
      using errcode = 'EK422';
  end if;
  if e.demo_player_id is not null or (e.payload ->> 'demo') = 'true' then
    raise exception 'Demo match events cannot be re-assigned' using errcode = 'EK422';
  end if;
  if p_player_id is not null then
    if e.type = 'GOAL' and p_player_id = e.related_player_id then
      raise exception 'That player is already named as the assist on this goal' using errcode = 'EK422';
    end if;
    v_lineup := private.confirmed_lineup(p_match_id, e.team_id);
    if v_lineup is not null then
      if not exists (select 1 from public.lineup_players where lineup_id = v_lineup and player_id = p_player_id) then
        raise exception 'That player is not in the team''s line-up for this match' using errcode = 'EK422';
      end if;
    elsif private.shirt_for(p_match_id, e.team_id, p_player_id) is null then
      raise exception 'Player is not in this team''s squad' using errcode = 'EK422';
    end if;
  end if;
  if e.player_id is not distinct from p_player_id then
    return to_jsonb(e);
  end if;
  v_before := to_jsonb(e);
  v_seq := private.bump_seq(p_match_id);
  update public.match_events set player_id = p_player_id, revised_seq = v_seq where id = p_event_id;
  return v_before;
end $$;

-- ── 2. Assists leaderboard ─────────────────────────────────────────────────
create or replace function public.public_top_assists(p_competition_id uuid)
returns table (rank integer, player_name text, team_id uuid, team_name text, team_short_name text, assists integer)
language sql stable security definer set search_path = '' as $$
  with a as (
    select e.related_player_id as player_id, e.team_id, count(*)::int as assists
    from public.match_events e
    join public.matches m on m.id = e.match_id
    join public.competitions c on c.id = m.competition_id
    join public.players pl on pl.id = e.related_player_id and not pl.is_placeholder
    where m.competition_id = p_competition_id
      and c.status <> 'DRAFT'
      and not m.is_demo
      and m.status in ('1H', 'HT', '2H', 'FT')
      and e.type = 'GOAL'
      and e.voided_at is null
      and e.period between 1 and 4
    group by e.related_player_id, e.team_id
  )
  select (rank() over (order by a.assists desc))::int, p.display_name, t.id, t.name, t.short_name, a.assists
  from a
  join public.players p on p.id = a.player_id
  join public.teams t on t.id = a.team_id
  order by a.assists desc, p.display_name, t.short_name;
$$;

-- ── 3. Match officials ─────────────────────────────────────────────────────
alter table public.matches add column if not exists officials jsonb not null default '[]'::jsonb;

create or replace function private.valid_officials(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 6
    and not exists (
      select 1 from jsonb_array_elements(p) o
      where jsonb_typeof(o) <> 'object'
         or coalesce(o ->> 'role', '') not in ('REFEREE', 'ASSISTANT_1', 'ASSISTANT_2', 'FOURTH', 'COMMISSIONER')
         or char_length(btrim(coalesce(o ->> 'name', ''))) not between 2 and 60);
$$;

create or replace function public.admin_set_officials(p_match_id uuid, p_officials jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.require_admin();
  v := coalesce((select jsonb_agg(jsonb_build_object('role', o ->> 'role', 'name', regexp_replace(btrim(o ->> 'name'), '\s+', ' ', 'g')))
                 from jsonb_array_elements(coalesce(p_officials, '[]'::jsonb)) o
                 where btrim(coalesce(o ->> 'name', '')) <> ''), '[]'::jsonb);
  if not private.valid_officials(v) then
    raise exception 'Check the officials: each needs a role and a name (2–60 characters), at most 6' using errcode = 'EK422';
  end if;
  update public.matches set officials = v where id = p_match_id;
  if not found then
    raise exception 'Match not found' using errcode = 'EK404';
  end if;
  perform private.audit('OFFICIALS_SET', 'match', p_match_id, p_match_id, null, null, jsonb_build_object('officials', v));
  perform private.after_match_change(p_match_id, 'OFFICIALS_SET');
  return v;
end $$;

create or replace function private.public_match_row(m public.matches)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id, 'status', m.status, 'seq', m.seq,
    'home_score', m.home_score, 'away_score', m.away_score,
    'scheduled_at', m.scheduled_at, 'status_note', m.status_note,
    'started_at', m.started_at, 'finished_at', m.finished_at,
    'current_period', m.current_period,
    'period_started_at', m.period_started_at, 'period_ended_at', m.period_ended_at,
    'period_offset_seconds', m.period_offset_seconds, 'clock_running', m.clock_running,
    'paused_at', m.paused_at, 'accumulated_pause_seconds', m.accumulated_pause_seconds,
    'stoppage_seconds', m.stoppage_seconds,
    'half_seconds', (select d.half_seconds from private.match_durations(m.id) d),
    'et_half_seconds', (select d.et_half_seconds from private.match_durations(m.id) d),
    'special_rules', nullif(private.match_rules(m.id), '{}'::jsonb),
    'active_base_seconds', private.active_base_seconds(m.id),
    'is_demo', m.is_demo,
    'officials', m.officials
  );
$$;

-- ── Grants ─────────────────────────────────────────────────────────────────
revoke all on function private.attribute_assist(uuid, uuid, uuid), private.valid_officials(jsonb) from public, anon, authenticated;
revoke all on function public.assign_event_assist(uuid, uuid, uuid, uuid), public.admin_assign_event_assist(uuid, uuid, uuid, text),
  public.admin_set_officials(uuid, jsonb) from public, anon;
grant execute on function public.assign_event_assist(uuid, uuid, uuid, uuid), public.admin_assign_event_assist(uuid, uuid, uuid, text),
  public.admin_set_officials(uuid, jsonb) to authenticated;
revoke all on function public.public_top_assists(uuid) from public;
grant execute on function public.public_top_assists(uuid) to anon, authenticated;
