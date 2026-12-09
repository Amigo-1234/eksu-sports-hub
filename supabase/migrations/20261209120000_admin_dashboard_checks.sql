-- Admin dashboard checks in one admin-only read. The dashboard used to query
-- matches.is_demo / officials / lineup_override_at directly, which signed-in
-- staff have no column grant for, so every check silently failed.

create or replace function public.admin_dashboard_checks()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    -- Past fixtures still SCHEDULED (more than 3 hours after kick-off): no result entered.
    'stale', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label) order by s.scheduled_at), '[]'::jsonb) from (
        select m.id, m.scheduled_at, h.short_name || ' v ' || a.short_name as label
        from public.matches m join public.teams h on h.id = m.home_team_id join public.teams a on a.id = m.away_team_id
        where m.status = 'SCHEDULED' and not m.is_demo and m.scheduled_at < now() - interval '3 hours'
        order by m.scheduled_at limit 200) s),
    -- Goals recorded without a scorer.
    'unnamed', (select coalesce(jsonb_agg(jsonb_build_object('match_id', u.match_id, 'label', u.label, 'n', u.n)), '[]'::jsonb) from (
        select e.match_id, min(h.short_name || ' v ' || a.short_name) as label, count(*) as n
        from public.match_events e join public.matches m on m.id = e.match_id
        join public.teams h on h.id = m.home_team_id join public.teams a on a.id = m.away_team_id
        where e.type in ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL') and e.player_id is null and e.voided_at is null
          and e.demo_player_id is null and not m.is_demo
        group by e.match_id limit 100) u),
    -- Readiness facts for the next 7 days.
    'readiness', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', m.id,
          'home_lineup', m.lineup_override_at is not null or exists (select 1 from public.match_lineups l where l.match_id = m.id and l.team_id = m.home_team_id and l.status = 'CONFIRMED'),
          'away_lineup', m.lineup_override_at is not null or exists (select 1 from public.match_lineups l where l.match_id = m.id and l.team_id = m.away_team_id and l.status = 'CONFIRMED'),
          'venue', coalesce(v.name, ''),
          'officials', jsonb_typeof(m.officials) = 'array' and jsonb_array_length(m.officials) > 0)), '[]'::jsonb)
        from public.matches m left join public.venues v on v.id = m.venue_id
        where m.status = 'SCHEDULED' and not m.is_demo
          and m.scheduled_at >= now() - interval '15 minutes' and m.scheduled_at <= now() + interval '7 days'));
end $$;

revoke all on function public.admin_dashboard_checks() from public, anon;
grant execute on function public.admin_dashboard_checks() to authenticated;
