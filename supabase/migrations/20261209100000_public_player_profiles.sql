-- Public player profiles (SEO phase 2). Additive only: one new column with a
-- safe default, read-only public functions and one admin switch.
--
-- Who gets a public profile: exactly the players the site already publishes
-- on team squad pages (public_team_squad): an active squad place in the
-- current season, an active (non-test) team, not a placeholder, and screening
-- not rejected/suspended (or CLEARED when screening is required) — and not
-- opted out with players.public_profile = false.
--
-- Only names, shirt numbers, positions, teams and match records are exposed.
-- Never matric numbers, phone numbers, documents or screening details.

-- ── 1. Opt-out switch (consent / minors safeguard) ─────────────────────────
alter table public.players
  add column if not exists public_profile boolean not null default true;

comment on column public.players.public_profile is
  'false hides the player''s public profile page and removes it from the sitemap (squad lists still show the name).';

-- ── 2. The public roster (one row per player per public squad place) ───────
create or replace function private.public_player_roster()
returns table (player_id uuid, player_name text, team_id uuid, shirt_number integer, player_position text, is_captain boolean, player_updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, t.id, sp.shirt_number::integer, sp.position, sp.is_captain, p.updated_at
  from public.teams t
  join public.squads s on s.team_id = t.id
  join public.seasons se on se.id = s.season_id and se.is_current and se.archived_at is null
  join public.squad_players sp on sp.squad_id = s.id and sp.active
  join public.players p on p.id = sp.player_id and not p.is_placeholder and p.public_profile
  where t.active
    and t.name !~* '\(test\)'
    and case when private.screening_required() then exists (
          select 1 from public.player_screenings ps
          where ps.player_id = sp.player_id and ps.team_id = t.id and ps.season_id = s.season_id and ps.status = 'CLEARED')
        else not exists (
          select 1 from public.player_screenings ps
          where ps.player_id = sp.player_id and ps.team_id = t.id and ps.season_id = s.season_id and ps.status in ('REJECTED', 'SUSPENDED'))
        end
$$;
revoke all on function private.public_player_roster() from public, anon, authenticated;

-- ── 3. Index of public players (sitemap, squad/scorer/lineup links) ────────
-- last_activity_at: the latest of the player record and their latest recorded
-- match event (drives the sitemap lastmod).
create or replace function public.public_player_index()
returns table (player_id uuid, player_name text, team_id uuid, shirt_number integer, player_position text, is_captain boolean, last_activity_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.player_id, r.player_name, r.team_id, r.shirt_number, r.player_position, r.is_captain,
    greatest(r.player_updated_at, (
      select max(e.recorded_at) from public.match_events e
      join public.matches m on m.id = e.match_id and not m.is_demo
      where e.voided_at is null and (e.player_id = r.player_id or e.related_player_id = r.player_id)))
  from private.public_player_roster() r
  order by r.player_name, r.player_id
$$;
revoke all on function public.public_player_index() from public;
grant execute on function public.public_player_index() to anon, authenticated;

-- ── 4. One player's public profile ─────────────────────────────────────────
-- Statistics come only from recorded, non-voided events in public, non-demo
-- matches of non-draft competitions. An appearance is a match where the player
-- started, came on as a substitute, or has a recorded goal/card/assist.
create or replace function public.public_player_profile(p_player_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with roster as (
    select * from private.public_player_roster() where player_id = p_player_id
  ),
  pub_matches as (
    select m.id, m.competition_id, m.home_team_id, m.away_team_id, m.home_score, m.away_score, m.status, m.scheduled_at
    from public.matches m
    join public.competitions c on c.id = m.competition_id and c.status <> 'DRAFT'
    where not m.is_demo and m.status in ('1H', 'HT', '2H', 'FT')
  ),
  ev as (
    select e.match_id, e.team_id, e.type, e.player_id, e.related_player_id
    from public.match_events e
    join pub_matches m on m.id = e.match_id
    where e.voided_at is null and e.period between 1 and 4
      and (e.player_id = p_player_id or e.related_player_id = p_player_id)
  ),
  lineup as (
    select ml.match_id, ml.team_id, lp.role
    from public.lineup_players lp
    join public.match_lineups ml on ml.id = lp.lineup_id and ml.status = 'CONFIRMED'
    join pub_matches m on m.id = ml.match_id
    where lp.player_id = p_player_id
  ),
  per_match as (
    select m.id as match_id, m.competition_id, m.scheduled_at, m.status, m.home_team_id, m.away_team_id, m.home_score, m.away_score,
      coalesce(l.team_id, (select e.team_id from ev e where e.match_id = m.id and e.type <> 'OWN_GOAL' limit 1),
               (select e.team_id from ev e where e.match_id = m.id limit 1)) as team_id,
      (l.role = 'STARTER') as started,
      exists (select 1 from ev e where e.match_id = m.id and e.type = 'SUBSTITUTION' and e.related_player_id = p_player_id) as came_on,
      (select count(*) from ev e where e.match_id = m.id and e.type in ('GOAL', 'PENALTY_GOAL') and e.player_id = p_player_id)::int as goals,
      (select count(*) from ev e where e.match_id = m.id and e.type = 'PENALTY_GOAL' and e.player_id = p_player_id)::int as penalty_goals,
      (select count(*) from ev e where e.match_id = m.id and e.type = 'GOAL' and e.related_player_id = p_player_id)::int as assists,
      (select count(*) from ev e where e.match_id = m.id and e.type = 'YELLOW_CARD' and e.player_id = p_player_id)::int as yellow_cards,
      (select count(*) from ev e where e.match_id = m.id and e.type in ('RED_CARD', 'SECOND_YELLOW') and e.player_id = p_player_id)::int as red_cards,
      (select count(*) from ev e where e.match_id = m.id and e.type = 'OWN_GOAL' and e.player_id = p_player_id)::int as own_goals
    from pub_matches m
    left join lineup l on l.match_id = m.id
    where l.match_id is not null or exists (select 1 from ev e where e.match_id = m.id)
  ),
  apps as (
    -- An unused substitute is not an appearance.
    select * from per_match
    where started or came_on or goals > 0 or assists > 0 or yellow_cards > 0 or red_cards > 0 or own_goals > 0
  )
  select case when not exists (select 1 from roster) then null else jsonb_build_object(
    'player_id', p_player_id,
    'name', (select player_name from roster limit 1),
    'teams', (select jsonb_agg(jsonb_build_object('team_id', r.team_id, 'shirt_number', r.shirt_number, 'position', r.player_position, 'is_captain', r.is_captain) order by r.team_id) from roster r),
    'totals', (select jsonb_build_object(
        'appearances', count(*), 'starts', count(*) filter (where started),
        'sub_appearances', count(*) filter (where came_on and not coalesce(started, false)),
        'goals', coalesce(sum(goals), 0), 'penalty_goals', coalesce(sum(penalty_goals), 0), 'assists', coalesce(sum(assists), 0),
        'yellow_cards', coalesce(sum(yellow_cards), 0), 'red_cards', coalesce(sum(red_cards), 0)) from apps),
    'by_competition', coalesce((select jsonb_agg(x order by x->>'competition_id') from (
        select jsonb_build_object('competition_id', competition_id, 'appearances', count(*),
          'goals', sum(goals), 'assists', sum(assists), 'yellow_cards', sum(yellow_cards), 'red_cards', sum(red_cards)) x
        from apps group by competition_id) s), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object(
        'match_id', a.match_id, 'competition_id', a.competition_id, 'kickoff_at', a.scheduled_at, 'status', a.status,
        'team_id', a.team_id, 'home_team_id', a.home_team_id, 'away_team_id', a.away_team_id,
        'home_score', a.home_score, 'away_score', a.away_score,
        'started', coalesce(a.started, false), 'came_on', a.came_on,
        'goals', a.goals, 'assists', a.assists, 'yellow_cards', a.yellow_cards, 'red_cards', a.red_cards) order by a.scheduled_at desc)
      from apps a), '[]'::jsonb)
  ) end
$$;
revoke all on function public.public_player_profile(uuid) from public;
grant execute on function public.public_player_profile(uuid) to anon, authenticated;

-- ── 5. Admin: show or hide a player's public profile ───────────────────────
create or replace function public.admin_set_player_public_profile(p_player_id uuid, p_public boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.players set public_profile = coalesce(p_public, true), updated_at = now() where id = p_player_id;
  if not found then
    raise exception 'Player not found' using errcode = 'EK404';
  end if;
end $$;
revoke all on function public.admin_set_player_public_profile(uuid, boolean) from public, anon;
grant execute on function public.admin_set_player_public_profile(uuid, boolean) to authenticated;
