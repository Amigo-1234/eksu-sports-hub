-- Push notification titles: plain words, no emoji ("GOAL", "YELLOW CARD", "RED CARD").
-- Same function as before (live definition), only the three title lines change.
CREATE OR REPLACE FUNCTION private.notification_content(p_match_id uuid, p_type text, p_event_id uuid, p_tag text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.matches; e public.match_events; home text; away text; comp text; venue text; prefix text := '';
  score text; who text; team text; title text; body text; mins int; sc integer[];
begin
  select * into m from public.matches where id = p_match_id;
  select name into home from public.teams where id = m.home_team_id;
  select name into away from public.teams where id = m.away_team_id;
  select short_name into comp from public.competitions where id = m.competition_id;
  select name into venue from public.venues where id = m.venue_id;
  if m.is_demo then
    prefix := case when coalesce(m.round_label, '') ~* 'test' then 'TEST · ' else 'DEMO · ' end;
  end if;
  if p_event_id is not null then
    select * into e from public.match_events where id = p_event_id;
  end if;
  -- A goal: the score at that goal. Anything else (incl. a correction): the score now.
  sc := private.notification_score(m.id, case when p_type = 'GOAL' then e.seq end);
  score := format('%s %s–%s %s', home, sc[1], sc[2], away);
  if p_event_id is not null then
    select name into team from public.teams where id = e.team_id;
    who := nullif(btrim(coalesce((select display_name from public.players where id = e.player_id),
      (select display_name from public.demo_lineup_players where id = e.demo_player_id), '')), '');
  end if;

  case p_type
    when 'GOAL' then
      title := case e.type when 'OWN_GOAL' then 'OWN GOAL' when 'PENALTY_GOAL' then 'PENALTY GOAL' else 'GOAL' end;
      body := score || E'\n' || private.notification_minute(e) || coalesce(' · ' || who || case when e.type = 'OWN_GOAL' then ' (own goal)' else '' end, '');
    when 'YELLOW_CARD' then
      title := 'YELLOW CARD';
      body := team || E'\n' || coalesce(who || ' · ', '') || private.notification_minute(e);
    when 'RED_CARD' then
      title := case e.type when 'SECOND_YELLOW' then 'SECOND YELLOW' when 'EXCLUSION' then 'SENT OFF' else 'RED CARD' end;
      if e.type = 'EXCLUSION' then
        body := team || E'\n' || coalesce(who || ' excluded from the match · ', 'Player excluded from the match · ') || private.notification_minute(e);
      elsif coalesce(m.special_rules, '{}'::jsonb) ? 'red_card_suspension_seconds' then
        body := team || E'\n' || coalesce(who || ' · ', '') || (m.special_rules ->> 'red_card_suspension_seconds') || '-second suspension · ' || private.notification_minute(e);
      else
        body := team || E'\n' || coalesce(who || ' sent off · ', 'Player sent off · ') || private.notification_minute(e);
      end if;
    when 'KICKOFF' then
      title := 'KICK-OFF';
      body := format('%s vs %s is under way', home, away);
    when 'HALF_TIME' then
      title := 'HALF-TIME';
      body := score;
    when 'SECOND_HALF' then
      title := 'SECOND HALF';
      body := score || E'\nThe second half is under way';
    when 'FULL_TIME' then
      title := 'FULL-TIME';
      body := score || coalesce(E'\nFull-time at ' || venue, '');
    when 'POSTPONED' then
      title := 'POSTPONED';
      body := format('%s vs %s has been postponed', home, away);
    when 'CANCELLED' then
      title := 'CANCELLED';
      body := format('%s vs %s has been cancelled', home, away);
    when 'ABANDONED' then
      title := 'ABANDONED';
      body := score || E'\nThe match has been abandoned';
    when 'MATCH_REMINDER' then
      mins := greatest(1, round(extract(epoch from (m.scheduled_at - now())) / 60)::int);
      title := upper(comp);
      body := format('%s vs %s starts in %s minute%s · %s', home, away, mins, case when mins = 1 then '' else 's' end,
        to_char(m.scheduled_at at time zone 'Africa/Lagos', 'HH24:MI'));
    when 'SCORE_CORRECTION' then
      title := 'SCORE CORRECTION';
      body := score || E'\nThe previous goal has been removed';
  end case;
  return jsonb_build_object('title', prefix || title, 'body', body, 'url', '/matches/' || m.id, 'tag', p_tag,
    'match_id', m.id, 'type', p_type);
end $function$;
