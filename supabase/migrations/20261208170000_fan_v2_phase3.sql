-- Fan V2 Phase 3: badges (computed on read from official results), admin
-- prediction controls (pause per competition, display-name moderation,
-- anomaly checks). No prediction, vote or point is ever edited by an admin.

-- ── Pause predictions per competition ─────────────────────────────────────
alter table public.competitions add column if not exists predictions_paused boolean not null default false;

-- Writes are refused by the database, whatever path they come from.
create or replace function private.fan_prediction_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.matches m join public.competitions c on c.id = m.competition_id
             where m.id = new.match_id and c.predictions_paused) then
    raise exception 'Predictions are paused for this competition.' using errcode = 'EK409';
  end if;
  return new;
end $$;
revoke all on function private.fan_prediction_guard() from public, anon, authenticated;

drop trigger if exists fan_predictions_guard on public.fan_predictions;
create trigger fan_predictions_guard before insert or update on public.fan_predictions
  for each row execute function private.fan_prediction_guard();

create or replace function public.admin_set_predictions_paused(p_competition_id uuid, p_paused boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before boolean;
begin
  perform private.require_admin();
  select predictions_paused into v_before from public.competitions where id = p_competition_id for update;
  if not found then
    raise exception 'Competition not found' using errcode = 'EK404';
  end if;
  if v_before is distinct from p_paused then
    update public.competitions set predictions_paused = p_paused where id = p_competition_id;
    perform private.audit(case when p_paused then 'FAN_PREDICTIONS_PAUSED' else 'FAN_PREDICTIONS_RESUMED' end,
      'competition', p_competition_id, null, null,
      jsonb_build_object('predictions_paused', v_before), jsonb_build_object('predictions_paused', p_paused));
  end if;
end $$;

-- ── Badges: facts only; the app turns them into badges ─────────────────────
create or replace function private.fan_badge_facts(p_device uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.id, m.scheduled_at, m.status, m.competition_id,
           private.fan_prediction_points(fp.home, fp.away, m.status, m.home_score, m.away_score) as pts
    from public.fan_predictions fp join public.matches m on m.id = fp.match_id
    where fp.device_id = p_device and private.match_is_public(m.id)
  ),
  settled as (
    select pts, sum(case when pts = 0 then 1 else 0 end) over (order by scheduled_at, id) as grp
    from mine where pts is not null
  ),
  vc as (
    select id from public.competitions
    where (name || ' ' || short_name) ~* '(inter-?faculty|\mvc\s*cup\M)'
  ),
  -- Finished competitions: every public match settled or void, at least one result.
  finished as (
    select m.competition_id from public.matches m
    where private.match_is_public(m.id)
    group by m.competition_id
    having bool_and(m.status in ('FT', 'CANCELLED', 'ABANDONED')) and bool_or(m.status = 'FT')
  ),
  comp_board as (
    select s.competition_id, s.device_id,
           rank() over (partition by s.competition_id order by sum(s.pts) desc, count(*) filter (where s.pts = 3) desc) as rnk
    from (select m.competition_id, fp.device_id,
                 private.fan_prediction_points(fp.home, fp.away, m.status, m.home_score, m.away_score) as pts
          from public.fan_predictions fp join public.matches m on m.id = fp.match_id
          join public.site_visitors v on v.device_id = fp.device_id
          where m.status = 'FT' and private.match_is_public(m.id)
            and m.competition_id in (select competition_id from finished)) s
    group by s.competition_id, s.device_id
    having sum(s.pts) > 0
  ),
  all_board as (
    select s.device_id, rank() over (order by sum(s.pts) desc, count(*) filter (where s.exact) desc) as rnk
    from private.fan_scored('-infinity', null) s join public.site_visitors v on v.device_id = s.device_id
    group by s.device_id
  )
  select jsonb_build_object(
    'submitted', (select count(*) from mine),
    'settled', (select count(*) from mine where pts is not null),
    'correct', (select count(*) from mine where pts > 0),
    'exact', (select count(*) from mine where pts = 3),
    'best_streak', coalesce((select max(n) from (select count(*) filter (where pts > 0) n from settled group by grp) g), 0),
    'vc_predictions', (select count(*) from mine where competition_id in (select id from vc)),
    'rank_all', (select rnk from all_board where device_id = p_device),
    'champion_of', coalesce((select jsonb_agg(c.name order by c.name) from comp_board b join public.competitions c on c.id = b.competition_id
                             where b.device_id = p_device and b.rnk = 1), '[]'::jsonb))
$$;
revoke all on function private.fan_badge_facts(uuid) from public, anon, authenticated;

-- Extras for the Prediction League page: paused competitions and my badge facts.
create or replace function public.service_fan_extras(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_device uuid := private.fan_device_or_null(p_token);
begin
  return jsonb_build_object(
    'paused', coalesce((select jsonb_agg(id) from public.competitions where predictions_paused), '[]'::jsonb),
    'badges', case when v_device is null then null else private.fan_badge_facts(v_device) end);
end $$;
revoke all on function public.service_fan_extras(text) from public, anon, authenticated;
grant execute on function public.service_fan_extras(text) to service_role;

-- ── Display-name moderation (audited; points are untouched) ────────────────
create or replace function public.admin_fan_rename(p_device_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before text; v_name text;
begin
  perform private.require_admin();
  v_name := private.visitor_name(p_name);
  select display_name into v_before from public.site_visitors where device_id = p_device_id for update;
  if not found then
    raise exception 'Fan not found' using errcode = 'EK404';
  end if;
  update public.site_visitors set display_name = v_name where device_id = p_device_id;
  perform private.audit('FAN_NAME_CHANGED', 'site_visitor', p_device_id, null, null,
    jsonb_build_object('display_name', v_before), jsonb_build_object('display_name', v_name));
end $$;

-- Fans by name (no contact details), plus integrity checks and the fan audit trail.
create or replace function public.admin_fan_moderation(p_query text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p_query, '')), '');
begin
  perform private.require_admin();
  return jsonb_build_object(
    'competitions', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'paused', c.predictions_paused,
                       'predictions', (select count(*) from public.fan_predictions fp join public.matches m on m.id = fp.match_id where m.competition_id = c.id))
                       order by c.predictions_paused desc, c.name), '[]'::jsonb)
                     from public.competitions c
                     where exists (select 1 from public.matches m where m.competition_id = c.id and private.match_is_public(m.id))),
    'fans', (select coalesce(jsonb_agg(f order by f.predictions desc, f.name), '[]'::jsonb) from (
               select v.device_id, v.display_name as name, v.first_seen_at as since,
                      (select count(*) from public.fan_predictions fp where fp.device_id = v.device_id) as predictions
               from public.site_visitors v
               where (v_q is null or v.display_name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%')
                 and (v_q is not null or exists (select 1 from public.fan_predictions fp where fp.device_id = v.device_id))
               order by predictions desc, v.display_name limit 40) f),
    'duplicate_names', (select coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'devices', d.n) order by d.n desc, d.name), '[]'::jsonb) from (
               select min(v.display_name) as name, count(*) as n
               from public.site_visitors v
               where exists (select 1 from public.fan_predictions fp where fp.device_id = v.device_id)
               group by lower(btrim(v.display_name)) having count(*) > 1 limit 30) d),
    'late_predictions', (select count(*) from public.fan_predictions fp join public.matches m on m.id = fp.match_id
                         where fp.updated_at >= m.scheduled_at and m.status <> 'SCHEDULED'),
    'busiest_hour', (select coalesce(jsonb_agg(b order by b.n desc), '[]'::jsonb) from (
               select v.display_name as name, count(*) as n
               from public.fan_predictions fp join public.site_visitors v on v.device_id = fp.device_id
               where fp.updated_at > now() - interval '1 hour'
               group by v.display_name having count(*) >= 15 limit 10) b),
    'audit', (select coalesce(jsonb_agg(a order by a.at desc), '[]'::jsonb) from (
               select l.created_at as at, l.action, coalesce(p.display_name, 'System') as actor, l.before_state as before, l.after_state as after
               from public.audit_log l left join public.profiles p on p.id = l.actor_id
               where l.action like 'FAN\_%'
               order by l.created_at desc limit 30) a));
end $$;

revoke all on function public.admin_set_predictions_paused(uuid, boolean), public.admin_fan_rename(uuid, text), public.admin_fan_moderation(text) from public, anon;
grant execute on function public.admin_set_predictions_paused(uuid, boolean), public.admin_fan_rename(uuid, text), public.admin_fan_moderation(text) to authenticated;
