-- Matchday V2 (phase 1). Additive only: no table, column or row is removed.
--
-- 1. Screening switch: player screening is no longer required for line-ups
--    (setting `screening_required`, default off). History and tables stay;
--    turning the setting back on restores the old rule. Players with an
--    explicit REJECTED / SUSPENDED decision stay ineligible either way.
-- 2. Provisional (placeholder) players: "F8 Player 7" style squad slots for
--    teams without registered players, created on demand, marked
--    players.is_placeholder, never shown as real people (public squads,
--    search, top scorers and registered-team lists exclude them). An admin
--    can swap a placeholder for a real player in one match; that match's
--    line-up and events follow, nothing is duplicated.
-- 3. Name the scorer later: a goal can be recorded with no player and the
--    scorer assigned (or corrected) afterwards. The same event row is
--    updated: no second goal, no second notification. Updated events carry
--    revised_seq so live clients re-fetch them.
-- 4. Match statistics recorded by the operator (shots, corners, fouls,
--    offsides, saves). Untracked values stay NULL ("unavailable"), never 0.

-- ── 1. Settings + screening switch ─────────────────────────────────────────
create table if not exists private.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
revoke all on private.app_settings from public, anon, authenticated;
insert into private.app_settings (key, value) values ('screening_required', 'false'::jsonb)
on conflict (key) do nothing;

create or replace function private.screening_required()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::boolean from private.app_settings where key = 'screening_required'), true);
$$;

alter table public.players add column if not exists is_placeholder boolean not null default false;
create index if not exists players_placeholder_idx on public.players (is_placeholder) where is_placeholder;

/*
 * Eligibility of a player for a match: active squad member and not
 * representing another team in the competition. Screening counts only while
 * `screening_required` is on (placeholders never need it); an explicit
 * REJECTED / SUSPENDED decision always blocks.
 */
create or replace function private.match_eligibility(p_match_id uuid, p_team uuid, p_player uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_season uuid; v_comp uuid; v_status text; v_placeholder boolean;
begin
  select c.season_id, c.id into v_season, v_comp
  from public.matches m join public.competitions c on c.id = m.competition_id where m.id = p_match_id;
  if private.active_squad_shirt(p_player, p_team, v_season) is null then
    return 'NOT_IN_SQUAD';
  end if;
  select is_placeholder into v_placeholder from public.players where id = p_player;
  if not coalesce(v_placeholder, false) then
    v_status := private.screening_status(p_player, p_team, v_season, v_comp);
    if private.screening_required() then
      if v_status <> 'CLEARED' then
        return v_status;
      end if;
    elsif v_status in ('REJECTED', 'SUSPENDED') then
      return v_status;
    end if;
  end if;
  if private.team_conflict(p_player, p_team, v_season, v_comp) is not null then
    return 'CONFLICT';
  end if;
  return 'CLEARED';
end $$;

-- Joining a squad: screening only while required (placeholders never);
-- explicit REJECTED / SUSPENDED decisions always block. Conflict rule unchanged.
create or replace function private.guard_squad_player()
returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.squads; v_status text; v_other text; v_placeholder boolean;
begin
  if new.active and (tg_op = 'INSERT' or not old.active or new.player_id <> old.player_id or new.squad_id <> old.squad_id) then
    select * into s from public.squads where id = new.squad_id;
    select is_placeholder into v_placeholder from public.players where id = new.player_id;
    if not coalesce(v_placeholder, false) then
      v_status := private.screening_status(new.player_id, s.team_id, s.season_id, null);
      if private.screening_required() and v_status <> 'CLEARED' then
        raise exception 'Only screened and CLEARED players can join a squad (this player is %)',
          replace(lower(v_status), '_', ' ') using errcode = 'EK422';
      elsif v_status in ('REJECTED', 'SUSPENDED') then
        raise exception 'This player''s registration was %: they cannot join a squad', lower(v_status) using errcode = 'EK422';
      end if;
    end if;
    v_other := private.team_conflict(new.player_id, s.team_id, s.season_id, null);
    if v_other is not null then
      raise exception 'This player is already active for %. A player cannot represent two teams in the same competition unless its rules allow it.',
        v_other using errcode = 'EK409';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.active and not new.active then
    new.left_at := coalesce(new.left_at, now());
  elsif tg_op = 'UPDATE' and not old.active and new.active then
    new.left_at := null;
    new.left_reason := null;
  end if;
  return new;
end $$;

-- Public squad list: registered, active, not a placeholder; screening only
-- while required (never an explicitly rejected/suspended player).
create or replace function public.public_team_squad(p_team_id uuid)
returns table (player_name text, shirt_number integer, player_position text, is_captain boolean)
language sql stable security definer set search_path = '' as $$
  select p.display_name, sp.shirt_number::integer, sp.position, sp.is_captain
  from public.teams t
  join public.squads s on s.team_id = t.id
  join public.seasons se on se.id = s.season_id and se.is_current and se.archived_at is null
  join public.squad_players sp on sp.squad_id = s.id and sp.active
  join public.players p on p.id = sp.player_id and not p.is_placeholder
  where t.id = p_team_id
    and t.active
    and case when private.screening_required() then exists (
          select 1 from public.player_screenings ps
          where ps.player_id = sp.player_id and ps.team_id = t.id and ps.season_id = s.season_id and ps.status = 'CLEARED')
        else not exists (
          select 1 from public.player_screenings ps
          where ps.player_id = sp.player_id and ps.team_id = t.id and ps.season_id = s.season_id and ps.status in ('REJECTED', 'SUSPENDED'))
        end
  order by case sp.position when 'GK' then 1 when 'DF' then 2 when 'MF' then 3 when 'FW' then 4 else 5 end,
    sp.shirt_number, p.display_name;
$$;

create or replace function public.public_search_players(p_q text, p_limit int default 20)
returns table (player_name text, shirt_number integer, team_id uuid)
language sql stable security definer set search_path = '' as $$
  with q as (
    select replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') as term
  )
  select p.display_name, sp.shirt_number::integer, t.id
  from q, public.teams t
  join public.squads s on s.team_id = t.id
  join public.seasons se on se.id = s.season_id and se.is_current and se.archived_at is null
  join public.squad_players sp on sp.squad_id = s.id and sp.active
  join public.players p on p.id = sp.player_id and not p.is_placeholder
  where char_length(q.term) between 2 and 60
    and t.active
    and p.display_name ilike '%' || q.term || '%'
    and case when private.screening_required() then exists (
          select 1 from public.player_screenings ps
          where ps.player_id = sp.player_id and ps.team_id = t.id and ps.season_id = s.season_id and ps.status = 'CLEARED')
        else not exists (
          select 1 from public.player_screenings ps
          where ps.player_id = sp.player_id and ps.team_id = t.id and ps.season_id = s.season_id and ps.status in ('REJECTED', 'SUSPENDED'))
        end
  order by (p.display_name ilike q.term || '%') desc, p.display_name
  limit greatest(1, least(coalesce(p_limit, 20), 50))
$$;

-- A team with only provisional players is not "registered".
create or replace function public.public_registered_teams()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select distinct t.id
  from public.teams t
  join public.squads s on s.team_id = t.id
  join public.seasons se on se.id = s.season_id and se.is_current and se.archived_at is null
  where t.active and exists (
    select 1 from public.squad_players sp join public.players p on p.id = sp.player_id
    where sp.squad_id = s.id and sp.active and not p.is_placeholder)
$$;

-- Golden Boot: identified scorers only (unknown or provisional players are not ranked).
create or replace function public.public_top_scorers(p_competition_id uuid)
returns table (rank integer, player_name text, team_id uuid, team_name text, team_short_name text, goals integer)
language sql stable security definer set search_path = '' as $$
  with g as (
    select e.player_id, e.team_id, count(*)::int as goals
    from public.match_events e
    join public.matches m on m.id = e.match_id
    join public.competitions c on c.id = m.competition_id
    join public.players pl on pl.id = e.player_id and not pl.is_placeholder
    where m.competition_id = p_competition_id
      and c.status <> 'DRAFT'
      and not m.is_demo
      and m.status in ('1H', 'HT', '2H', 'FT')
      and e.type in ('GOAL', 'PENALTY_GOAL')
      and e.voided_at is null
      and e.period between 1 and 4
    group by e.player_id, e.team_id
  )
  select (rank() over (order by g.goals desc))::int, p.display_name, t.id, t.name, t.short_name, g.goals
  from g
  join public.players p on p.id = g.player_id
  join public.teams t on t.id = g.team_id
  order by g.goals desc, p.display_name, t.short_name;
$$;

-- Admin squad editor: with screening off, registered (pending / unscreened)
-- players are offered and shown as eligible; rejected/suspended never are.
create or replace function public.admin_squad(p_team_id uuid, p_season_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.squads; v_required boolean := private.screening_required();
begin
  perform private.require_admin();
  select * into s from public.squads where team_id = p_team_id and season_id = p_season_id;
  return jsonb_build_object(
    'squad', case when s.id is null then null else jsonb_build_object('id', s.id) end,
    'screening_required', v_required,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', sp.id, 'player_id', sp.player_id, 'name', p.display_name, 'shirt_number', sp.shirt_number,
        'position', sp.position, 'captain', sp.is_captain, 'active', sp.active, 'joined_at', sp.joined_at,
        'left_at', sp.left_at, 'left_reason', sp.left_reason, 'provisional', p.is_placeholder,
        'eligibility', case
          when p.is_placeholder then 'CLEARED'
          when not v_required and private.screening_status(sp.player_id, s.team_id, s.season_id, null) in ('PENDING', 'NOT_SCREENED') then 'CLEARED'
          else private.screening_status(sp.player_id, s.team_id, s.season_id, null) end)
        order by sp.active desc, sp.shirt_number)
      from public.squad_players sp join public.players p on p.id = sp.player_id where sp.squad_id = s.id), '[]'::jsonb),
    -- Registered for this team + season (cleared, or pending while screening is off) and not yet in the squad.
    'candidates', coalesce((select jsonb_agg(jsonb_build_object('player_id', p.id, 'name', p.display_name,
        'conflict', private.team_conflict(p.id, p_team_id, p_season_id, null)) order by p.display_name)
      from public.player_screenings ps join public.players p on p.id = ps.player_id
      where ps.team_id = p_team_id and ps.season_id = p_season_id and ps.competition_id is null
        and (ps.status = 'CLEARED' or (not v_required and ps.status = 'PENDING'))
        and not exists (select 1 from public.squad_players sp where sp.squad_id = s.id and sp.player_id = p.id)), '[]'::jsonb)
  );
end $$;

-- ── 2. Provisional players ─────────────────────────────────────────────────
/*
 * Prefix for a team's provisional names: the first word of its short name
 * ("F8 BALLERS FC" → "F8"), or the whole short name when the opponent starts
 * with the same word (TMA 200L v TMA 400L). All-capital words of 5+ letters
 * are title-cased ("DOWNFALL" → "Downfall").
 */
create or replace function private.placeholder_prefix(p_team uuid, p_opponent uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_short text; v_opp text; v_first text;
begin
  select btrim(coalesce(nullif(short_name, ''), name)) into v_short from public.teams where id = p_team;
  select btrim(coalesce(nullif(short_name, ''), name)) into v_opp from public.teams where id = p_opponent;
  v_first := split_part(v_short, ' ', 1);
  if v_opp is not null and upper(split_part(v_opp, ' ', 1)) = upper(v_first) then
    v_first := v_short;
  end if;
  if v_first ~ '^[A-Z]{5,}$' then
    v_first := initcap(v_first);
  end if;
  return left(v_first, 40);
end $$;

/*
 * Make sure a team has at least p_count provisional players in its season
 * squad (named "<prefix> Player <shirt>", shirts not used by real members).
 * Existing placeholders are reused. Returns how many were created.
 * Admins, or the operator with line-up control of the match.
 */
create or replace function public.prepare_placeholders(p_match_id uuid, p_team_id uuid, p_count integer default 18)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  m public.matches; v_season uuid; v_squad uuid; v_prefix text; v_have int; v_need int;
  v_shirt int := 0; v_player uuid; v_made int := 0;
begin
  if auth.uid() is null then
    raise exception 'Sign in to continue' using errcode = 'EK401';
  end if;
  select * into m from public.matches where id = p_match_id;
  if not found then
    raise exception 'Match not found' using errcode = 'EK404';
  end if;
  if not (private.has_role('ADMIN') or private.has_lineup_control(p_match_id)) then
    raise exception 'Only an admin or the operator preparing this match can add provisional players' using errcode = 'EK403';
  end if;
  if p_team_id is null or p_team_id not in (m.home_team_id, m.away_team_id) then
    raise exception 'That team is not playing in this match' using errcode = 'EK422';
  end if;
  if m.is_demo then
    raise exception 'Demo matches use test line-ups, not provisional players' using errcode = 'EK422';
  end if;
  if p_count is null or p_count < 1 or p_count > 30 then
    raise exception 'Choose between 1 and 30 provisional players' using errcode = 'EK422';
  end if;

  select c.season_id into v_season from public.competitions c where c.id = m.competition_id;
  select id into v_squad from public.squads where team_id = p_team_id and season_id = v_season;
  if v_squad is null then
    insert into public.squads (team_id, season_id) values (p_team_id, v_season) returning id into v_squad;
  end if;

  select count(*) into v_have from public.squad_players sp join public.players p on p.id = sp.player_id
  where sp.squad_id = v_squad and sp.active and p.is_placeholder;
  v_need := p_count - v_have;
  if v_need <= 0 then
    return 0;
  end if;

  v_prefix := private.placeholder_prefix(p_team_id, case when p_team_id = m.home_team_id then m.away_team_id else m.home_team_id end);
  while v_made < v_need and v_shirt < 99 loop
    v_shirt := v_shirt + 1;
    continue when exists (select 1 from public.squad_players where squad_id = v_squad and active and shirt_number = v_shirt);
    insert into public.players (display_name, is_placeholder, registered_by)
    values (format('%s Player %s', v_prefix, v_shirt), true, auth.uid())
    returning id into v_player;
    insert into public.squad_players (squad_id, player_id, shirt_number, position, is_captain)
    values (v_squad, v_player, v_shirt, null, false);
    v_made := v_made + 1;
  end loop;

  perform private.audit('PLACEHOLDERS_PREPARED', 'team', p_team_id, p_match_id, null, null,
    jsonb_build_object('created', v_made, 'requested', p_count, 'prefix', v_prefix));
  return v_made;
end $$;

-- ── 3. Event attribution (name the player later) ──────────────────────────
alter table public.match_events add column if not exists revised_seq bigint;

-- Event types whose player may be assigned or changed after recording.
create or replace function private.attributable_type(p_type text)
returns boolean language sql immutable set search_path = '' as $$
  select p_type in ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL', 'PENALTY_MISS', 'PENALTY_SAVED', 'PENALTY_AWARDED', 'INJURY');
$$;

/*
 * Shared core: set (or clear) the player on one event of a match. The player
 * must belong to the event's team (its confirmed line-up when it has one).
 * Bumps the match sequence and marks the event revised so every client
 * re-fetches it. Never inserts an event, so no notification is re-sent.
 */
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

-- Operator (assigned, in control): name / change / clear the player of an event.
create or replace function public.assign_event_player(p_match_id uuid, p_intent_id uuid, p_event_id uuid, p_player_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_before jsonb;
begin
  m := private.begin_command(p_match_id, p_intent_id, 'ASSIGN_PLAYER');
  if m.id is null then return private.canonical_state(p_match_id, true); end if;
  perform private.require_status(m, array['1H', 'HT', '2H', 'FT']::public.match_status[], 'Naming a player');
  perform private.require_control(m);
  v_before := private.attribute_event(p_match_id, p_event_id, p_player_id);
  perform private.finish_command(p_match_id, p_intent_id, 'ASSIGN_PLAYER', 'EVENT_PLAYER_ASSIGNED', 'match_event', p_event_id, v_before,
    jsonb_build_object('player_id', p_player_id));
  return private.canonical_state(p_match_id);
end $$;

-- Admin (any time after kick-off, with a reason): same correction from the dashboard.
create or replace function public.admin_assign_event_player(p_match_id uuid, p_event_id uuid, p_player_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_before jsonb; v_intent uuid := gen_random_uuid();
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
  v_before := private.attribute_event(p_match_id, p_event_id, p_player_id);
  perform private.finish_command(p_match_id, v_intent, 'ADMIN_ASSIGN_PLAYER', 'EVENT_PLAYER_ASSIGNED', 'match_event', p_event_id, v_before,
    jsonb_build_object('player_id', p_player_id, 'reason', btrim(p_reason)));
  return private.canonical_state(p_match_id);
end $$;

/*
 * Admin: in one match, swap a provisional player for a real squad member.
 * The line-up entry keeps its shirt and position; the match's events by the
 * placeholder now belong to the real player. Other matches are untouched.
 */
create or replace function public.admin_replace_placeholder(p_match_id uuid, p_placeholder_id uuid, p_player_id uuid, p_reason text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_team uuid; v_seq bigint; v_events int; v_lineups int; v_season uuid;
begin
  perform private.require_admin();
  select * into m from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found' using errcode = 'EK404';
  end if;
  if not exists (select 1 from public.players where id = p_placeholder_id and is_placeholder) then
    raise exception 'That is not a provisional player' using errcode = 'EK422';
  end if;
  if exists (select 1 from public.players where id = p_player_id and is_placeholder) or not exists (select 1 from public.players where id = p_player_id) then
    raise exception 'Choose a registered player' using errcode = 'EK422';
  end if;
  select l.team_id into v_team from public.match_lineups l join public.lineup_players lp on lp.lineup_id = l.id
  where l.match_id = p_match_id and lp.player_id = p_placeholder_id limit 1;
  if v_team is null then
    select e.team_id into v_team from public.match_events e
    where e.match_id = p_match_id and p_placeholder_id in (e.player_id, e.related_player_id) limit 1;
  end if;
  if v_team is null then
    raise exception 'That provisional player was not used in this match' using errcode = 'EK422';
  end if;
  select c.season_id into v_season from public.competitions c where c.id = m.competition_id;
  if private.active_squad_shirt(p_player_id, v_team, v_season) is null then
    raise exception 'The real player must be in this team''s squad first' using errcode = 'EK422';
  end if;
  if exists (select 1 from public.match_lineups l join public.lineup_players lp on lp.lineup_id = l.id
             where l.match_id = p_match_id and l.team_id = v_team and lp.player_id = p_player_id) then
    raise exception 'That player is already in this team''s line-up for the match' using errcode = 'EK409';
  end if;

  perform set_config('eksu.lineup_correction', 'on', true);
  update public.lineup_players lp set player_id = p_player_id
  from public.match_lineups l
  where lp.lineup_id = l.id and l.match_id = p_match_id and l.team_id = v_team and lp.player_id = p_placeholder_id;
  get diagnostics v_lineups = row_count;
  perform set_config('eksu.lineup_correction', '', true);

  v_seq := private.bump_seq(p_match_id);
  update public.match_events set
    player_id = case when player_id = p_placeholder_id then p_player_id else player_id end,
    related_player_id = case when related_player_id = p_placeholder_id then p_player_id else related_player_id end,
    revised_seq = v_seq
  where match_id = p_match_id and team_id = v_team and p_placeholder_id in (player_id, related_player_id);
  get diagnostics v_events = row_count;

  perform private.audit('PLACEHOLDER_REPLACED', 'match', p_match_id, p_match_id, null, null,
    jsonb_build_object('placeholder_id', p_placeholder_id, 'player_id', p_player_id, 'team_id', v_team,
      'lineup_entries', v_lineups, 'events', v_events, 'reason', nullif(btrim(coalesce(p_reason, '')), '')));
  perform private.after_match_change(p_match_id, 'PLACEHOLDER_REPLACED');
  return v_lineups + v_events;
end $$;

-- ── 4. Match statistics ────────────────────────────────────────────────────
create table if not exists public.match_team_stats (
  match_id uuid not null references public.matches (id) on delete cascade,
  team_id uuid not null references public.teams (id),
  shots_on integer check (shots_on >= 0),
  shots_off integer check (shots_off >= 0),
  shots_blocked integer check (shots_blocked >= 0),
  corners integer check (corners >= 0),
  fouls integer check (fouls >= 0),
  offsides integer check (offsides >= 0),
  saves integer check (saves >= 0),
  updated_at timestamptz not null default now(),
  primary key (match_id, team_id)
);
alter table public.match_team_stats enable row level security;
alter table public.match_team_stats force row level security;
revoke all on public.match_team_stats from public, anon, authenticated;

create or replace function private.stats_json(p_match_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when count(*) = 0 then null else jsonb_object_agg(s.team_id::text, jsonb_build_object(
    'shots_on', s.shots_on, 'shots_off', s.shots_off, 'shots_blocked', s.shots_blocked, 'corners', s.corners,
    'fouls', s.fouls, 'offsides', s.offsides, 'saves', s.saves)) end
  from public.match_team_stats s where s.match_id = p_match_id;
$$;

/*
 * Operator: add (+1) or take back (-1) one statistic for a team. Idempotent
 * on the intent id like every match command; never below zero.
 */
create or replace function public.record_stat(p_match_id uuid, p_intent_id uuid, p_team_id uuid, p_stat text, p_delta integer default 1)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.matches;
begin
  m := private.begin_command(p_match_id, p_intent_id, 'RECORD_STAT');
  if m.id is null then return private.canonical_state(p_match_id, true); end if;
  perform private.require_status(m, array['1H', 'HT', '2H']::public.match_status[], 'Recording statistics');
  perform private.require_control(m);
  if p_team_id is null or p_team_id not in (m.home_team_id, m.away_team_id) then
    raise exception 'Team is not playing in this match' using errcode = 'EK422';
  end if;
  if p_stat not in ('shots_on', 'shots_off', 'shots_blocked', 'corners', 'fouls', 'offsides', 'saves') then
    raise exception 'Unknown statistic %', p_stat using errcode = 'EK422';
  end if;
  if p_delta not in (-1, 1) then
    raise exception 'Statistics change one at a time' using errcode = 'EK422';
  end if;
  insert into public.match_team_stats (match_id, team_id) values (p_match_id, p_team_id) on conflict do nothing;
  execute format('update public.match_team_stats set %1$I = greatest(0, coalesce(%1$I, 0) + $1), updated_at = now() where match_id = $2 and team_id = $3', p_stat)
    using p_delta, p_match_id, p_team_id;
  perform private.bump_seq(p_match_id);
  perform private.finish_command(p_match_id, p_intent_id, 'RECORD_STAT', 'STAT_RECORDED', 'match', p_match_id, null,
    jsonb_build_object('team_id', p_team_id, 'stat', p_stat, 'delta', p_delta));
  return private.canonical_state(p_match_id);
end $$;

-- ── 5. Feeds: stats + revised events ───────────────────────────────────────
create or replace function private.canonical_state(p_match_id uuid, p_replayed boolean default false)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'match', private.match_snapshot(p_match_id),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'seq', e.seq,
        'type', e.type,
        'period', e.period,
        'minute', e.minute,
        'minute_extra', e.minute_extra,
        'team_id', e.team_id,
        'player_id', coalesce(e.player_id, e.demo_player_id),
        'related_player_id', coalesce(e.related_player_id, e.demo_related_player_id),
        'shirt_number', coalesce(private.shirt_for(e.match_id, e.team_id, e.player_id),
          (select d.shirt_number from public.demo_lineup_players d where d.id = e.demo_player_id)),
        'related_shirt_number', coalesce(private.shirt_for(e.match_id, e.team_id, e.related_player_id),
          (select d.shirt_number from public.demo_lineup_players d where d.id = e.demo_related_player_id)),
        'recorded_at', e.recorded_at,
        'client_ts', e.client_ts,
        'voided_at', e.voided_at,
        'void_reason', e.void_reason,
        'active_at', private.event_active_seconds(e)
      ) order by e.seq)
      from public.match_events e where e.match_id = p_match_id
    ), '[]'::jsonb),
    'log', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'at', a.created_at, 'action', a.action,
        'detail', a.after_state -> 'detail'
      ) order by a.created_at)
      from public.audit_log a
      where a.match_id = p_match_id
        and a.action in ('MATCH_STARTED', 'PERIOD_ENDED', 'PERIOD_STARTED', 'MATCH_FINALISED',
                         'PAUSED', 'RESUMED', 'STOPPAGE_SET', 'OPERATOR_TAKEOVER')
    ), '[]'::jsonb),
    'stats', private.stats_json(p_match_id),
    'server_time', clock_timestamp(),
    'replayed', p_replayed
  );
$$;

create or replace function public.public_match_feed(p_match_id uuid, p_after_seq bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.matches;
begin
  if not private.match_is_public(p_match_id) then
    return null;
  end if;
  select * into m from public.matches where id = p_match_id;
  return jsonb_build_object(
    'match', private.public_match_row(m),
    -- New events, plus events revised since (e.g. a scorer named later).
    'events', coalesce((
      select jsonb_agg(private.public_event(e) order by e.seq)
      from public.match_events e
      where e.match_id = p_match_id and greatest(e.seq, coalesce(e.revised_seq, 0)) > coalesce(p_after_seq, 0)
    ), '[]'::jsonb),
    'voided_ids', coalesce((
      select jsonb_agg(e.id order by e.seq)
      from public.match_events e where e.match_id = p_match_id and e.voided_at is not null
    ), '[]'::jsonb),
    'lineups', case when m.is_demo then private.demo_public_lineups(p_match_id) else private.public_lineups(p_match_id) end,
    'stats', case when m.is_demo then private.demo_stats_json(p_match_id)
                  else (select jsonb_build_object('official', true, 'teams', private.stats_json(p_match_id))
                        where private.stats_json(p_match_id) is not null) end,
    'server_time', clock_timestamp()
  );
end $$;

-- ── 6. Grants ──────────────────────────────────────────────────────────────
revoke all on function
  private.screening_required(), private.placeholder_prefix(uuid, uuid), private.attributable_type(text),
  private.attribute_event(uuid, uuid, uuid), private.stats_json(uuid)
from public, anon, authenticated;
revoke all on function
  public.prepare_placeholders(uuid, uuid, integer), public.assign_event_player(uuid, uuid, uuid, uuid),
  public.admin_assign_event_player(uuid, uuid, uuid, text), public.admin_replace_placeholder(uuid, uuid, uuid, text),
  public.record_stat(uuid, uuid, uuid, text, integer)
from public, anon;
grant execute on function
  public.prepare_placeholders(uuid, uuid, integer), public.assign_event_player(uuid, uuid, uuid, uuid),
  public.admin_assign_event_player(uuid, uuid, uuid, text), public.admin_replace_placeholder(uuid, uuid, uuid, text),
  public.record_stat(uuid, uuid, uuid, text, integer)
to authenticated;
