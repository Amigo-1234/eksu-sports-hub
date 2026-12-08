-- Fan V2 phase 2: faculty supporters + fan polls. Additive only.
-- Same model as the rest of the fan features: device cookie + light sign-in
-- name; tables closed to anon/authenticated; the site's server calls the
-- service_* functions; admins use admin_* functions (audited).
--
-- Faculty supporters (just fans: it never claims anyone plays for or is
-- registered with a faculty):
--  * one faculty per fan; a fan can switch at most once every 14 days;
--  * a faculty only earns points from matches that kicked off AFTER the fan
--    joined it, so switching to a winning faculty brings no points with it;
--  * faculties are ranked by a smoothed average per fan (each faculty starts
--    with 5 "average" fans), so neither size nor one lucky fan decides it.
--
-- Polls: opinion only, separate from predictions and results. One vote per
-- fan per poll, final. Admins create and close polls; results are counts.

create table public.fan_supporters (
  device_id uuid primary key references public.notification_devices (id) on delete cascade,
  faculty_id uuid not null references public.faculties (id) on delete cascade,
  since timestamptz not null default now(),
  changes int not null default 0
);
create index fan_supporters_faculty_idx on public.fan_supporters (faculty_id);

create table public.fan_polls (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 5 and 140),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 16),
  competition_id uuid references public.competitions (id) on delete set null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index fan_polls_competition_idx on public.fan_polls (competition_id, created_at desc);

create table public.fan_poll_votes (
  poll_id uuid not null references public.fan_polls (id) on delete cascade,
  device_id uuid not null references public.notification_devices (id) on delete cascade,
  option_id text not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, device_id)
);
create index fan_poll_votes_poll_idx on public.fan_poll_votes (poll_id, option_id);

do $$
declare t text;
begin
  foreach t in array array['fan_supporters', 'fan_polls', 'fan_poll_votes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ── Faculty supporters ─────────────────────────────────────────────────────
create or replace function public.service_fan_support(p_token text, p_faculty_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d public.notification_devices;
  cur public.fan_supporters;
begin
  d := private.audience_device(p_token);
  if not private.rate_hit('fan-support', d.id::text, 10, 3600) then
    raise exception 'Slow down a little and try again.' using errcode = 'EK429';
  end if;
  if not exists (select 1 from public.site_visitors where device_id = d.id) then
    raise exception 'Pick a nickname first.' using errcode = 'EK401';
  end if;
  if not exists (select 1 from public.faculties where id = p_faculty_id) then
    raise exception 'Choose a faculty from the list.' using errcode = 'EK422';
  end if;
  select * into cur from public.fan_supporters where device_id = d.id;
  if found then
    if cur.faculty_id = p_faculty_id then
      return private.fan_faculty_board(d.id, null);
    end if;
    if cur.since > now() - interval '14 days' then
      raise exception 'You can switch faculty once every 14 days. Next switch: %.',
        to_char((cur.since + interval '14 days') at time zone 'Africa/Lagos', 'FMDD Mon, HH12:MI am') using errcode = 'EK409';
    end if;
    update public.fan_supporters set faculty_id = p_faculty_id, since = now(), changes = changes + 1 where device_id = d.id;
  else
    insert into public.fan_supporters (device_id, faculty_id) values (d.id, p_faculty_id);
  end if;
  return private.fan_faculty_board(d.id, null);
end $$;

-- Settled points each supporter earned for their faculty (matches after they joined it).
create or replace function private.fan_faculty_points(p_competition_id uuid)
returns table (device_id uuid, faculty_id uuid, pts int, exact boolean)
language sql stable set search_path = '' as $$
  select s.device_id, s.faculty_id,
         private.fan_prediction_points(fp.home, fp.away, m.status, m.home_score, m.away_score),
         (fp.home = m.home_score and fp.away = m.away_score)
  from public.fan_supporters s
  join public.fan_predictions fp on fp.device_id = s.device_id
  join public.matches m on m.id = fp.match_id
  where m.status = 'FT' and m.scheduled_at >= s.since
    and (p_competition_id is null or m.competition_id = p_competition_id)
    and private.match_is_public(m.id)
$$;

-- Faculty table. p_competition_id limits points to one competition.
create or replace function private.fan_faculty_board(p_device uuid, p_competition_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_rows jsonb;
  v_me jsonb;
  v_fans jsonb;
  v_prior numeric;
begin
  -- Average points per active fan across all faculties (the smoothing prior).
  select coalesce(avg(t), 0) into v_prior
  from (select sum(pts) t from private.fan_faculty_points(p_competition_id) group by device_id) x;

  with per_fan as (
    select faculty_id, device_id, sum(pts) pts, count(*) settled, count(*) filter (where pts > 0) correct
    from private.fan_faculty_points(p_competition_id) group by faculty_id, device_id
  ),
  fac as (
    select f.id, f.name, f.code,
           (select count(*) from public.fan_supporters s where s.faculty_id = f.id) as supporters,
           count(p.device_id) as active,
           coalesce(sum(p.pts), 0)::int as points,
           coalesce(sum(p.correct), 0)::int as correct,
           coalesce(sum(p.settled), 0)::int as settled,
           (coalesce(sum(p.pts), 0) + 5 * v_prior) / (count(p.device_id) + 5) as score
    from public.faculties f left join per_fan p on p.faculty_id = f.id
    group by f.id, f.name, f.code
  ),
  ranked as (
    select *, rank() over (order by score desc, points desc) as rank from fac where supporters > 0
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', rank, 'faculty_id', id, 'name', name, 'code', code, 'supporters', supporters, 'active', active,
           'points', points, 'avg', case when active > 0 then round(points::numeric / active, 2) else 0 end,
           'accuracy', case when settled > 0 then round(100.0 * correct / settled) end,
           'score', round(score, 2)) order by rank, name), '[]'::jsonb)
    into v_rows from ranked;

  if p_device is not null then
    select jsonb_build_object('faculty_id', s.faculty_id, 'name', f.name, 'since', s.since, 'can_switch_at', s.since + interval '14 days')
      into v_me
    from public.fan_supporters s join public.faculties f on f.id = s.faculty_id where s.device_id = p_device;

    if v_me is not null then
      select coalesce(jsonb_agg(to_jsonb(x) order by x.rank, x.name), '[]'::jsonb) into v_fans from (
        select rank() over (order by sum(p.pts) desc, count(*) filter (where p.exact) desc) as rank,
               v.display_name as name, sum(p.pts)::int as points, count(*)::int as played,
               count(*) filter (where p.exact)::int as exact, count(*) filter (where p.pts > 0)::int as correct,
               p.device_id = p_device as me
        from private.fan_faculty_points(p_competition_id) p join public.site_visitors v on v.device_id = p.device_id
        where p.faculty_id = (v_me ->> 'faculty_id')::uuid
        group by p.device_id, v.display_name
        order by 1 limit 20) x;
    end if;
  end if;

  return jsonb_build_object('rows', v_rows, 'me', v_me, 'my_faculty_fans', coalesce(v_fans, '[]'::jsonb),
    'faculties', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'code', code) order by name), '[]'::jsonb) from public.faculties));
end $$;

create or replace function public.service_fan_faculty_board(p_token text default null, p_competition_id uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.fan_faculty_board(private.fan_device_or_null(p_token), p_competition_id) $$;

-- ── Polls ──────────────────────────────────────────────────────────────────
create or replace function private.fan_poll_json(p public.fan_polls, p_device uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'question', p.question, 'status', p.status, 'competition_id', p.competition_id, 'created_at', p.created_at,
    'total', (select count(*) from public.fan_poll_votes v where v.poll_id = p.id),
    'mine', (select option_id from public.fan_poll_votes v where v.poll_id = p.id and v.device_id = p_device),
    'options', (select jsonb_agg(jsonb_build_object('id', o ->> 'id', 'label', o ->> 'label',
                  'votes', (select count(*) from public.fan_poll_votes v where v.poll_id = p.id and v.option_id = o ->> 'id')) order by ord)
                from jsonb_array_elements(p.options) with ordinality as e(o, ord)))
$$;

-- Open polls plus polls closed in the last 30 days (for one competition, or site-wide when null).
create or replace function public.service_fan_polls(p_token text default null, p_competition_id uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.fan_poll_json(p, private.fan_device_or_null(p_token)) order by p.status desc, p.created_at desc), '[]'::jsonb)
  from (select * from public.fan_polls
        where (p_competition_id is null or competition_id = p_competition_id or competition_id is null)
          and (status = 'OPEN' or closed_at > now() - interval '30 days')
        order by created_at desc limit 10) p
$$;

create or replace function public.service_fan_poll_vote(p_token text, p_poll_id uuid, p_option_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d public.notification_devices;
  p public.fan_polls;
begin
  d := private.audience_device(p_token);
  if not private.rate_hit('fan-poll', d.id::text, 30, 3600) then
    raise exception 'Slow down a little and try again.' using errcode = 'EK429';
  end if;
  select * into p from public.fan_polls where id = p_poll_id;
  if not found then
    raise exception 'Poll not found' using errcode = 'EK404';
  end if;
  if p.status <> 'OPEN' then
    raise exception 'This poll is closed.' using errcode = 'EK409';
  end if;
  if not exists (select 1 from jsonb_array_elements(p.options) o where o ->> 'id' = p_option_id) then
    raise exception 'Pick one of the answers.' using errcode = 'EK422';
  end if;
  if exists (select 1 from public.fan_poll_votes where poll_id = p.id and device_id = d.id) then
    raise exception 'You have already voted in this poll.' using errcode = 'EK409';
  end if;
  insert into public.fan_poll_votes (poll_id, device_id, option_id) values (p.id, d.id, p_option_id);
  return private.fan_poll_json(p, d.id);
end $$;

-- Admin: create (options = text labels) and close. Audited; votes are never edited.
create or replace function public.admin_create_poll(p_question text, p_options text[], p_competition_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_opts jsonb; v_labels text[];
begin
  perform private.require_admin();
  -- Blank answers dropped; repeats (ignoring case and spaces) kept once, first spelling wins.
  select array_agg(label order by first_ord) into v_labels
  from (select (array_agg(regexp_replace(btrim(l), '\s+', ' ', 'g') order by ord))[1] as label, min(ord) first_ord
        from unnest(p_options) with ordinality as u(l, ord) where btrim(coalesce(l, '')) <> ''
        group by lower(regexp_replace(btrim(l), '\s+', ' ', 'g'))) x;
  if coalesce(char_length(btrim(p_question)), 0) not between 5 and 140 then
    raise exception 'The question must be 5–140 characters.' using errcode = 'EK422';
  end if;
  if coalesce(array_length(v_labels, 1), 0) not between 2 and 16 or exists (select 1 from unnest(v_labels) l where char_length(l) > 60) then
    raise exception 'Give 2–16 different answers, each up to 60 characters.' using errcode = 'EK422';
  end if;
  select jsonb_agg(jsonb_build_object('id', 'o' || ord, 'label', l) order by ord) into v_opts
  from unnest(v_labels) with ordinality as u(l, ord);
  insert into public.fan_polls (question, options, competition_id) values (btrim(p_question), v_opts, p_competition_id) returning id into v_id;
  perform private.audit('FAN_POLL_CREATED', 'fan_poll', v_id, null, null, null, (select to_jsonb(p) from public.fan_polls p where p.id = v_id));
  return v_id;
end $$;

create or replace function public.admin_close_poll(p_poll_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.fan_polls set status = 'CLOSED', closed_at = now() where id = p_poll_id and status = 'OPEN';
  if not found then
    raise exception 'Poll not found or already closed' using errcode = 'EK404';
  end if;
  perform private.audit('FAN_POLL_CLOSED', 'fan_poll', p_poll_id, null, null, null, null);
end $$;

-- Admin overview: polls with results, supporter counts, prediction participation.
create or replace function public.admin_fan_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'polls', (select coalesce(jsonb_agg(private.fan_poll_json(p, null) order by p.created_at desc), '[]'::jsonb)
              from (select * from public.fan_polls order by created_at desc limit 50) p),
    'supporters', (select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'fans', n) order by n desc), '[]'::jsonb)
                   from (select faculty_id, count(*) n from public.fan_supporters group by faculty_id) s join public.faculties f on f.id = s.faculty_id),
    'predictions', jsonb_build_object(
      'total', (select count(*) from public.fan_predictions),
      'fans', (select count(distinct device_id) from public.fan_predictions),
      'last_7_days', (select count(*) from public.fan_predictions where created_at > now() - interval '7 days')));
end $$;

revoke all on function public.service_fan_support(text, uuid), public.service_fan_faculty_board(text, uuid),
  public.service_fan_polls(text, uuid), public.service_fan_poll_vote(text, uuid, text) from public, anon, authenticated;
grant execute on function public.service_fan_support(text, uuid), public.service_fan_faculty_board(text, uuid),
  public.service_fan_polls(text, uuid), public.service_fan_poll_vote(text, uuid, text) to service_role;
revoke all on function private.fan_faculty_points(uuid), private.fan_faculty_board(uuid, uuid), private.fan_poll_json(public.fan_polls, uuid) from public, anon, authenticated;
revoke all on function public.admin_create_poll(text, text[], uuid), public.admin_close_poll(uuid), public.admin_fan_overview() from public, anon;
grant execute on function public.admin_create_poll(text, text[], uuid), public.admin_close_poll(uuid), public.admin_fan_overview() to authenticated;
