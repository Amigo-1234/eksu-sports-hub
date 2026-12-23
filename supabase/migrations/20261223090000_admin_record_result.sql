-- Phase 2 admin time-savers. Additive only: two new admin RPCs, no table or
-- data changes.
--
-- 1. admin_record_result: enter the result of a fixture that was not run
--    through the live console.
--      WALKOVER: awarded score, no events (as walkovers were entered by hand).
--      RESULT:   played match whose scorers are unknown or come later: goals
--                are recorded as events without a player at the last minute of
--                the 2nd half, so the score stays event-derived and the
--                dashboard lists them under "goals without a scorer" for naming.
--    Only for SCHEDULED fixtures with no events; audited; standings recomputed;
--    the usual full-time notification fires (status trigger).
--
-- 2. admin_swap_shirts: swap the shirt numbers of two active members of one
--    squad in one step (the unique-number index otherwise needs a temporary
--    number). Audited.

create or replace function public.admin_record_result(
  p_match_id uuid, p_kind text, p_home integer, p_away integer, p_note text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.matches; v_before jsonb; v_half int; v_minute int; v_seq bigint; i int; v_note text := btrim(coalesce(p_note, ''));
begin
  perform private.require_admin();
  if p_kind not in ('WALKOVER', 'RESULT') then
    raise exception 'Choose walkover or result' using errcode = 'EK422';
  end if;
  if p_home is null or p_away is null or p_home < 0 or p_away < 0 or p_home > 50 or p_away > 50 then
    raise exception 'Enter both scores (0–50)' using errcode = 'EK422';
  end if;
  if v_note = '' then
    raise exception 'A note is required (e.g. who reported the result, or which team received the walkover)' using errcode = 'EK422';
  end if;
  if p_kind = 'WALKOVER' and p_home = p_away then
    raise exception 'A walkover needs a winner' using errcode = 'EK422';
  end if;
  select * into m from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'Match not found' using errcode = 'EK404';
  end if;
  if m.status <> 'SCHEDULED' then
    raise exception 'Only scheduled fixtures can be given a result here (this one is %)', m.status using errcode = 'EK409';
  end if;
  if exists (select 1 from public.match_events where match_id = p_match_id) then
    raise exception 'This match already has events; correct it from the match page instead' using errcode = 'EK409';
  end if;
  v_before := private.match_snapshot(p_match_id);

  if p_kind = 'WALKOVER' then
    update public.matches set status = 'FT', home_score = p_home, away_score = p_away,
      clock_running = false, status_note = left('Walkover. ' || v_note, 300)
    where id = p_match_id;
  else
    select d.half_seconds into v_half from private.match_durations(p_match_id) d;
    v_half := coalesce(v_half, 45 * 60);
    update public.matches set
      started_at = m.scheduled_at, current_period = 2,
      period_started_at = m.scheduled_at + make_interval(secs => v_half + 600),
      period_ended_at = m.scheduled_at + make_interval(secs => 2 * v_half + 600),
      period_offset_seconds = v_half, clock_running = false, paused_at = null,
      finished_at = m.scheduled_at + make_interval(secs => 2 * v_half + 600),
      status_note = left('Result entered by admin. ' || v_note, 300)
    where id = p_match_id;
    insert into public.match_periods (match_id, period, offset_seconds, started_at, ended_at, accumulated_pause_seconds, stoppage_seconds) values
      (p_match_id, 1, 0, m.scheduled_at, m.scheduled_at + make_interval(secs => v_half), 0, 0),
      (p_match_id, 2, v_half, m.scheduled_at + make_interval(secs => v_half + 600), m.scheduled_at + make_interval(secs => 2 * v_half + 600), 0, 0);
    v_minute := private.period_minute_hi(p_match_id, 2);
    for i in 1 .. p_home + p_away loop
      v_seq := private.bump_seq(p_match_id);
      insert into public.match_events (id, match_id, seq, type, period, minute, minute_extra, team_id, payload, recorded_by)
      values (gen_random_uuid(), p_match_id, v_seq, 'GOAL', 2, v_minute, 0,
        case when i <= p_home then m.home_team_id else m.away_team_id end,
        jsonb_build_object('admin_correction', 'Result entry: scorer and minute not known yet'), auth.uid());
    end loop;
    update public.matches set status = 'FT' where id = p_match_id;
    perform private.recompute_score(p_match_id);
  end if;

  perform private.bump_seq(p_match_id);
  perform private.recompute_standings(m.competition_id);
  perform private.audit(case when p_kind = 'WALKOVER' then 'ADMIN_WALKOVER' else 'ADMIN_RESULT_ENTERED' end,
    'match', p_match_id, p_match_id, null, v_before,
    private.match_snapshot(p_match_id) || jsonb_build_object('detail', v_note));
  perform private.after_match_change(p_match_id, 'MATCH_FINALISED');
end $$;

revoke all on function public.admin_record_result(uuid, text, integer, integer, text) from public, anon;
grant execute on function public.admin_record_result(uuid, text, integer, integer, text) to authenticated;

create or replace function public.admin_swap_shirts(p_a uuid, p_b uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.squad_players; b public.squad_players; v_tmp smallint;
begin
  perform private.require_admin();
  select * into a from public.squad_players where id = p_a for update;
  select * into b from public.squad_players where id = p_b for update;
  if a.id is null or b.id is null or not a.active or not b.active then
    raise exception 'Both players must be active squad members' using errcode = 'EK422';
  end if;
  if a.squad_id <> b.squad_id or a.id = b.id then
    raise exception 'Choose two different players from the same squad' using errcode = 'EK422';
  end if;
  select n into v_tmp from generate_series(99, 1, -1) n
  where not exists (select 1 from public.squad_players s where s.squad_id = a.squad_id and s.active and s.shirt_number = n)
  limit 1;
  if v_tmp is null then
    raise exception 'No free shirt number in this squad to swap through' using errcode = 'EK409';
  end if;
  update public.squad_players set shirt_number = v_tmp where id = a.id;
  update public.squad_players set shirt_number = a.shirt_number where id = b.id;
  update public.squad_players set shirt_number = b.shirt_number where id = a.id;
  perform private.audit('ADMIN_SHIRTS_SWAPPED', 'squad', a.squad_id, null, null,
    jsonb_build_object(a.player_id::text, a.shirt_number, b.player_id::text, b.shirt_number),
    jsonb_build_object(a.player_id::text, b.shirt_number, b.player_id::text, a.shirt_number));
end $$;

revoke all on function public.admin_swap_shirts(uuid, uuid) from public, anon;
grant execute on function public.admin_swap_shirts(uuid, uuid) to authenticated;
