-- Match feed performance (no data changes, same output).
--
-- public_match_feed is the match centre's main read (≈95k calls in the stats
-- window, ~55 ms each). Most of the time went into building each event through
-- private.public_event(), which calls private.shirt_for() twice and four name
-- look-ups per event; every one of those is a SECURITY DEFINER function with its
-- own search_path, so none can be inlined. The events are now built in one
-- set-based query with the same rules:
--   shirt number = confirmed line-up shirt, else the squad shirt for that team's
--   season (active first), else the demo line-up shirt;
--   names = player display name, else the demo player name.
-- Checked against production before release: identical JSON for all 166 matches
-- (445 events); events part 21.9 ms -> 2.6 ms on a 13-event match.
-- Also: match stats are computed once instead of twice.
--
-- RLS: five policies re-evaluated auth.uid() for every row (Supabase advisor
-- auth_rls_initplan). Wrapping it in (select ...) evaluates it once per query.
-- Meaning, names and roles of the policies are unchanged.

begin;

create or replace function public.public_match_feed(p_match_id uuid, p_after_seq bigint default 0)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
declare m public.matches; v_stats jsonb;
begin
  if not private.match_is_public(p_match_id) then
    return null;
  end if;
  select * into m from public.matches where id = p_match_id;
  if not m.is_demo then
    v_stats := private.stats_json(p_match_id);
  end if;
  return jsonb_build_object(
    'match', private.public_match_row(m),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', e.id, 'seq', e.seq, 'type', e.type, 'period', e.period,
          'minute', e.minute, 'minute_extra', e.minute_extra, 'team_id', e.team_id,
          'shirt_number', coalesce(s1.shirt, d1.shirt_number),
          'related_shirt_number', coalesce(s2.shirt, d2.shirt_number),
          'player_name', coalesce(p1.display_name, d1.display_name),
          'related_player_name', coalesce(p2.display_name, d2.display_name),
          'voided', e.voided_at is not null
        ) order by e.seq)
      from public.match_events e
      join public.competitions c on c.id = m.competition_id
      left join public.players p1 on p1.id = e.player_id
      left join public.players p2 on p2.id = e.related_player_id
      left join public.demo_lineup_players d1 on d1.id = e.demo_player_id
      left join public.demo_lineup_players d2 on d2.id = e.demo_related_player_id
      left join lateral (select coalesce(
          (select lp.shirt_number from public.match_lineups l
             join public.lineup_players lp on lp.lineup_id = l.id
            where l.match_id = e.match_id and l.team_id = e.team_id and l.status = 'CONFIRMED' and lp.player_id = e.player_id),
          (select sp.shirt_number from public.squads s
             join public.squad_players sp on sp.squad_id = s.id and sp.player_id = e.player_id
            where s.team_id = e.team_id and s.season_id = c.season_id
            order by sp.active desc limit 1)) as shirt) s1 on true
      left join lateral (select coalesce(
          (select lp.shirt_number from public.match_lineups l
             join public.lineup_players lp on lp.lineup_id = l.id
            where l.match_id = e.match_id and l.team_id = e.team_id and l.status = 'CONFIRMED' and lp.player_id = e.related_player_id),
          (select sp.shirt_number from public.squads s
             join public.squad_players sp on sp.squad_id = s.id and sp.player_id = e.related_player_id
            where s.team_id = e.team_id and s.season_id = c.season_id
            order by sp.active desc limit 1)) as shirt) s2 on true
      where e.match_id = p_match_id
        and greatest(e.seq, coalesce(e.revised_seq, 0)) > coalesce(p_after_seq, 0)
    ), '[]'::jsonb),
    'voided_ids', coalesce((
      select jsonb_agg(e.id order by e.seq)
      from public.match_events e where e.match_id = p_match_id and e.voided_at is not null
    ), '[]'::jsonb),
    'lineups', case when m.is_demo then private.demo_public_lineups(p_match_id) else private.public_lineups(p_match_id) end,
    'stats', case when m.is_demo then private.demo_stats_json(p_match_id)
                  when v_stats is not null then jsonb_build_object('official', true, 'teams', v_stats)
             end,
    'server_time', clock_timestamp()
  );
end $function$;

-- Grants are unchanged by CREATE OR REPLACE; restated for clarity.
revoke all on function public.public_match_feed(uuid, bigint) from public;
grant execute on function public.public_match_feed(uuid, bigint) to anon, authenticated;

alter policy "read own profile or admin" on public.profiles
  using ((id = (select auth.uid())) or private.has_role('ADMIN'));
alter policy "update own profile" on public.profiles
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter policy "read own roles or admin" on public.user_roles
  using ((user_id = (select auth.uid())) or private.has_role('ADMIN'));
alter policy "read own assignments; admins/managers read all" on public.operator_assignments
  using (((user_id = (select auth.uid())) and active) or private.has_role('ADMIN') or private.has_role('MANAGER'));
alter policy "admins log own ai usage" on public.news_ai_usage
  with check (private.has_role('ADMIN') and (admin_id = (select auth.uid())));

commit;
