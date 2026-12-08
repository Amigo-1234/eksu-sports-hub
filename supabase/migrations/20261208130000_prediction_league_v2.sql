-- Prediction League V2 (phase 1). Additive: no new tables, no data changes.
-- Same identity (device cookie + light sign-in name) and the same scoring:
-- points are computed from verified full-time results every time they are
-- read (3 exact score, 1 right result, 0 otherwise), so they can never drift,
-- be double-counted or be edited by anyone.
--
-- Published rules (also shown on /predictions):
--  * A prediction can be made or changed until the scheduled kick-off
--    (server clock). A rescheduled match stays open until its new kick-off.
--  * Only matches that reach full time score. Postponed, cancelled or
--    abandoned matches are void (no points, no streak change).
--  * Knockout matches are scored on the final score; penalty shoot-outs
--    do not count.

-- Per-device settled predictions with points, newest first (shared helper).
create or replace function private.fan_scored(p_since timestamptz, p_competition_id uuid)
returns table (device_id uuid, match_id uuid, scheduled_at timestamptz, pts int, exact boolean)
language sql stable set search_path = '' as $$
  select fp.device_id, m.id, m.scheduled_at,
         private.fan_prediction_points(fp.home, fp.away, m.status, m.home_score, m.away_score),
         (fp.home = m.home_score and fp.away = m.away_score)
  from public.fan_predictions fp
  join public.matches m on m.id = fp.match_id
  where m.status = 'FT' and m.scheduled_at >= p_since
    and (p_competition_id is null or m.competition_id = p_competition_id)
    and private.match_is_public(m.id)
$$;

-- Current streak: settled predictions in a row (newest first) that earned points.
create or replace function private.fan_streaks(p_since timestamptz, p_competition_id uuid)
returns table (device_id uuid, streak int)
language sql stable set search_path = '' as $$
  select device_id, count(*) filter (where misses = 0)::int
  from (
    select s.device_id,
           sum(case when s.pts = 0 then 1 else 0 end) over (partition by s.device_id order by s.scheduled_at desc, s.match_id rows unbounded preceding) as misses
    from private.fan_scored(p_since, p_competition_id) s
  ) x
  group by device_id
$$;

-- Leaderboard (same signature; adds accuracy and streak per row).
create or replace function public.service_fan_leaderboard(p_period text default 'all', p_competition_id uuid default null,
  p_token text default null, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_since timestamptz;
  v_device uuid := private.fan_device_or_null(p_token);
  v_rows jsonb;
  v_me jsonb;
  v_players int;
begin
  if p_period not in ('week', 'all') then
    raise exception 'Unknown period' using errcode = 'EK422';
  end if;
  v_since := case when p_period = 'week'
    then (date_trunc('week', now() at time zone 'Africa/Lagos')) at time zone 'Africa/Lagos' else '-infinity'::timestamptz end;

  with totals as (
    select s.device_id, v.display_name as name, sum(s.pts)::int as points, count(*) filter (where s.exact)::int as exact,
           count(*) filter (where s.pts > 0)::int as correct, count(*)::int as played
    from private.fan_scored(v_since, p_competition_id) s join public.site_visitors v on v.device_id = s.device_id
    group by s.device_id, v.display_name
  ),
  ranked as (
    select t.*, coalesce(k.streak, 0) as streak, rank() over (order by t.points desc, t.exact desc) as rank
    from totals t left join private.fan_streaks(v_since, p_competition_id) k on k.device_id = t.device_id
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('rank', r.rank, 'name', r.name, 'points', r.points, 'exact', r.exact,
                'correct', r.correct, 'played', r.played, 'streak', r.streak, 'me', r.device_id = v_device) order by r.rank, r.name)
              from (select * from ranked order by rank, name limit greatest(1, least(p_limit, 100))) r), '[]'::jsonb),
    (select jsonb_build_object('rank', r.rank, 'name', r.name, 'points', r.points, 'exact', r.exact, 'correct', r.correct,
              'played', r.played, 'streak', r.streak)
       from ranked r where r.device_id = v_device),
    (select count(*)::int from ranked)
  into v_rows, v_me, v_players;

  return jsonb_build_object('period', p_period, 'rows', v_rows, 'me', v_me, 'players', v_players);
end $$;

-- Everything the Prediction League page needs for this browser in one call:
-- open matches (next 21 days) with my pick, my recent history, my stats.
create or replace function public.service_fan_predict_board(p_token text default null, p_competition_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_device uuid := private.fan_device_or_null(p_token);
  v_open jsonb;
  v_history jsonb;
  v_stats jsonb;
  v_name text;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'match_id', m.id, 'kickoff', m.scheduled_at,
           'count', (select count(*) from public.fan_predictions c where c.match_id = m.id),
           'mine', (select jsonb_build_object('home', fp.home, 'away', fp.away) from public.fan_predictions fp
                    where fp.match_id = m.id and fp.device_id = v_device))
         order by m.scheduled_at, m.id), '[]'::jsonb)
    into v_open
  from (select * from public.matches
        where status = 'SCHEDULED' and scheduled_at > now() and scheduled_at < now() + interval '21 days'
          and (p_competition_id is null or competition_id = p_competition_id)
          and private.match_is_public(id)
        order by scheduled_at limit 24) m;

  if v_device is not null then
    select display_name into v_name from public.site_visitors where device_id = v_device;

    select coalesce(jsonb_agg(h order by h.kickoff desc), '[]'::jsonb) into v_history
    from (
      select m.id as match_id, m.scheduled_at as kickoff,
             case when m.status = 'FT' then 'settled'
                  when m.status in ('POSTPONED', 'CANCELLED', 'ABANDONED') then 'void'
                  when m.status = 'SCHEDULED' and m.scheduled_at > now() then 'open'
                  else 'locked' end as state,
             fp.home, fp.away,
             case when m.status = 'FT' then m.home_score end as final_home,
             case when m.status = 'FT' then m.away_score end as final_away,
             private.fan_prediction_points(fp.home, fp.away, m.status, m.home_score, m.away_score) as points
      from public.fan_predictions fp join public.matches m on m.id = fp.match_id
      where fp.device_id = v_device and private.match_is_public(m.id)
        and (p_competition_id is null or m.competition_id = p_competition_id)
      order by m.scheduled_at desc limit 30
    ) h;

    with mine as (
      select m.status, m.scheduled_at,
             private.fan_prediction_points(fp.home, fp.away, m.status, m.home_score, m.away_score) as pts
      from public.fan_predictions fp join public.matches m on m.id = fp.match_id
      where fp.device_id = v_device and private.match_is_public(m.id)
        and (p_competition_id is null or m.competition_id = p_competition_id)
    ),
    board as (
      select s.device_id, sum(s.pts) as points, count(*) filter (where s.exact) as exact
      from private.fan_scored('-infinity', p_competition_id) s
      join public.site_visitors v on v.device_id = s.device_id
      group by s.device_id
    ),
    ranked as (select device_id, rank() over (order by points desc, exact desc) as rank from board)
    select jsonb_build_object(
      'points', coalesce((select sum(pts) from mine where pts is not null), 0),
      'submitted', (select count(*) from mine),
      'upcoming', (select count(*) from mine where status = 'SCHEDULED' and scheduled_at > now()),
      'settled', (select count(*) from mine where pts is not null),
      'correct', (select count(*) from mine where pts > 0),
      'exact', (select count(*) from mine where pts = 3),
      'streak', coalesce((select streak from private.fan_streaks('-infinity', p_competition_id) where device_id = v_device), 0),
      'rank', (select rank from ranked where device_id = v_device),
      'participants', (select count(*) from ranked))
    into v_stats;
  end if;

  return jsonb_build_object('server_now', now(), 'name', v_name, 'open', v_open,
    'history', coalesce(v_history, '[]'::jsonb), 'stats', v_stats,
    'participants', (select count(distinct s.device_id) from private.fan_scored('-infinity', p_competition_id) s));
end $$;

revoke all on function private.fan_scored(timestamptz, uuid), private.fan_streaks(timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.service_fan_predict_board(text, uuid) from public, anon, authenticated;
grant execute on function public.service_fan_predict_board(text, uuid) to service_role;
