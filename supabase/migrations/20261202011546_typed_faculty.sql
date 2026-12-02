-- Faculties that are not on the list: a new faculty team may type its faculty
-- (stored on the application and its players, never as a new faculty — the
-- admin adds the faculty to the list after checking it). Additive.
alter table public.registration_players alter column faculty_id drop not null;
alter table public.registration_players
  add column if not exists faculty_name text check (faculty_name is null or char_length(faculty_name) between 3 and 80);
alter table public.registration_players drop constraint if exists registration_players_faculty_given;
alter table public.registration_players add constraint registration_players_faculty_given
  check (faculty_id is not null or faculty_name is not null);

create or replace function public.service_submit_team_application(p jsonb, p_rate_key text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  w public.registration_windows; c public.competitions; t public.teams;
  v_id uuid; v_team uuid; v_ref text; v_rules uuid; v_proposed jsonb; v_kind text;
  v_name text := btrim(coalesce(p -> 'submitter' ->> 'name', ''));
  v_phone text := regexp_replace(coalesce(p -> 'submitter' ->> 'phone', ''), '[\s()-]', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(p -> 'submitter' ->> 'email', ''))), '');
  x jsonb; i int := 0; v_n int; v_pid uuid; v_key text; v_fac uuid; v_dep uuid; v_shirt int; v_pos text;
  v_photo text; v_doc text; v_captains int := 0; v_shirts int[] := '{}';
  nt jsonb; v_nt_name text; v_nt_fac uuid; v_nt_dep uuid; v_team_fac uuid; v_team_kind text; v_dep_name text;
  v_nt_fac_name text; v_team_fac_name text; v_fac_name text;
begin
  if not private.rate_hit('team-application', p_rate_key, 5, 600) then
    raise exception 'Too many submissions from this connection. Please wait a few minutes and try again.' using errcode = 'EK429';
  end if;
  begin
    v_id := (p ->> 'id')::uuid;
    v_team := nullif(p ->> 'team_id', '')::uuid;
    v_rules := nullif(p ->> 'rules_id', '')::uuid;
  exception when others then
    raise exception 'The application is incomplete' using errcode = 'EK422';
  end;
  if v_id is null then
    raise exception 'The application is incomplete' using errcode = 'EK422';
  end if;
  select * into w from public.registration_windows where id = nullif(p ->> 'window_id', '')::uuid for share;
  if not found or not w.application_mode then
    raise exception 'Registration not found' using errcode = 'EK404';
  end if;
  select * into c from public.competitions where id = w.competition_id;
  if private.window_phase(w) <> 'open' or c.status = 'ARCHIVED' then
    raise exception 'Registration for % is not open', c.name using errcode = 'EK409';
  end if;
  if exists (select 1 from public.registrations where id = v_id) then
    raise exception 'This application was already submitted' using errcode = 'EK409';
  end if;

  -- Representative.
  if char_length(v_name) not between 2 and 80 then
    raise exception 'Enter the representative''s full name' using errcode = 'EK422';
  end if;
  if v_phone !~ '^\+?[0-9]{10,15}$' then
    raise exception 'Enter a valid phone number' using errcode = 'EK422';
  end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 120) then
    raise exception 'Enter a valid email address, or leave it empty' using errcode = 'EK422';
  end if;

  -- Team: an existing eligible team, or a new one (pending until approved).
  if v_team is not null then
    select * into t from public.teams where id = v_team and active;
    if not found or not (t.kind::text = any (w.eligible_kinds)) then
      raise exception 'That team cannot enter %', c.name using errcode = 'EK422';
    end if;
    if exists (select 1 from public.registrations where registration_window_id = w.id and team_id = v_team
               and status not in ('REJECTED', 'WITHDRAWN', 'DRAFT')) then
      raise exception '% already has an application for %. Check its status with the reference you were given.', t.name, c.name
        using errcode = 'EK409';
    end if;
    v_team_kind := t.kind::text;
    v_team_fac := t.faculty_id;
  else
    if not w.allow_new_teams then
      raise exception 'Choose your team from the list' using errcode = 'EK422';
    end if;
    nt := p -> 'new_team';
    v_nt_name := regexp_replace(btrim(coalesce(nt ->> 'name', '')), '\s+', ' ', 'g');
    v_kind := upper(coalesce(nt ->> 'kind', ''));
    begin
      v_nt_fac := nullif(nt ->> 'faculty_id', '')::uuid;
      v_nt_dep := nullif(nt ->> 'department_id', '')::uuid;
    exception when others then
      raise exception 'Check the team''s faculty and department' using errcode = 'EK422';
    end;
    if char_length(v_nt_name) not between 3 and 60 then
      raise exception 'Enter the team name (3–60 characters)' using errcode = 'EK422';
    end if;
    if not (v_kind = any (w.eligible_kinds)) then
      raise exception 'That kind of team cannot enter %', c.name using errcode = 'EK422';
    end if;
    -- A faculty that is not on the list may be typed (faculty teams only); the admin adds it on review.
    v_nt_fac_name := nullif(regexp_replace(btrim(coalesce(nt ->> 'faculty_name', '')), '\s+', ' ', 'g'), '');
    if v_nt_fac is not null then
      v_nt_fac_name := null;
    end if;
    if v_kind = 'FACULTY' and v_nt_fac is null then
      if v_nt_fac_name is null or char_length(v_nt_fac_name) not between 3 and 80 then
        raise exception 'Choose the team''s faculty, or type it if it is not on the list' using errcode = 'EK422';
      end if;
      if exists (select 1 from public.faculties f
                 where lower(regexp_replace(f.name, '^faculty of\s+', '', 'i')) = lower(regexp_replace(v_nt_fac_name, '^faculty of\s+', '', 'i'))) then
        raise exception '% is on the list: choose it there instead of typing it', v_nt_fac_name using errcode = 'EK409';
      end if;
    elsif v_kind in ('FACULTY', 'DEPARTMENT') and (v_nt_fac is null or not exists (select 1 from public.faculties where id = v_nt_fac)) then
      raise exception 'Choose the team''s faculty' using errcode = 'EK422';
    end if;
    if v_kind = 'DEPARTMENT' and (v_nt_dep is null or not exists (select 1 from public.departments where id = v_nt_dep and faculty_id = v_nt_fac)) then
      raise exception 'Choose the team''s department' using errcode = 'EK422';
    end if;
    -- A faculty with a team on EKSU Sports Hub applies as that team (no duplicate faculty teams).
    if v_kind = 'FACULTY' and exists (select 1 from public.teams where active and kind = 'FACULTY' and faculty_id = v_nt_fac) then
      raise exception '% already has a team on EKSU Sports Hub. Choose it instead of registering a new team.',
        (select name from public.faculties where id = v_nt_fac) using errcode = 'EK409';
    end if;
    if exists (select 1 from public.teams where lower(name) = lower(v_nt_name)) then
      raise exception 'A team called % is already on EKSU Sports Hub. Choose it under "Existing team".', v_nt_name using errcode = 'EK409';
    end if;
    if exists (select 1 from public.registrations where registration_window_id = w.id and lower(proposed_team ->> 'name') = lower(v_nt_name)
               and status not in ('REJECTED', 'WITHDRAWN', 'DRAFT')) then
      raise exception 'A team called % has already applied. Check that application''s status instead.', v_nt_name using errcode = 'EK409';
    end if;
    v_proposed := jsonb_build_object(
      'name', v_nt_name, 'kind', v_kind,
      'category', case when upper(coalesce(nt ->> 'category', '')) in ('MEN', 'WOMEN', 'MIXED') then upper(nt ->> 'category') else c.category::text end,
      'faculty_id', v_nt_fac, 'faculty_name', v_nt_fac_name, 'department_id', case when v_kind = 'DEPARTMENT' then v_nt_dep end,
      'manager', nullif(left(btrim(coalesce(nt ->> 'manager', '')), 80), ''),
      'captain', nullif(left(btrim(coalesce(nt ->> 'captain', '')), 80), ''));
    v_team_kind := v_kind;
    v_team_fac := v_nt_fac;
    v_team_fac_name := v_nt_fac_name;
  end if;

  -- Rules: when published, the latest version must be the one accepted.
  if exists (select 1 from public.competition_rules where competition_id = c.id and status = 'PUBLISHED') then
    if v_rules is null or coalesce((p ->> 'accept_rules')::boolean, false) is not true
       or v_rules <> (select id from public.competition_rules where competition_id = c.id and status = 'PUBLISHED' order by version desc limit 1) then
      raise exception 'Read and accept the latest competition rules before submitting' using errcode = 'EK422';
    end if;
  else
    v_rules := null;
  end if;

  -- Squad.
  if jsonb_typeof(p -> 'players') <> 'array' then
    raise exception 'Add your players' using errcode = 'EK422';
  end if;
  v_n := jsonb_array_length(p -> 'players');
  if v_n < coalesce(w.min_squad, 1) then
    raise exception 'Add at least % players', coalesce(w.min_squad, 1) using errcode = 'EK422';
  end if;
  if v_n > least(coalesce(w.max_squad, 40), 40) then
    raise exception 'A squad can have at most % players', least(coalesce(w.max_squad, 40), 40) using errcode = 'EK422';
  end if;

  v_ref := private.new_registration_reference(w.reference_code);
  insert into public.registrations (id, reference, registration_window_id, competition_id, season_id, team_id, proposed_team, rules_id,
    submission_type, submitter_name, submitter_phone, submitter_email, status, submitted_at)
  values (v_id, v_ref, w.id, c.id, w.season_id, v_team, v_proposed, v_rules, 'TEAM_ROSTER', v_name, v_phone, v_email, 'UNDER_REVIEW', now());

  for x in select value from jsonb_array_elements(p -> 'players') loop
    i := i + 1;
    begin
      v_pid := (x ->> 'id')::uuid;
      v_fac := nullif(x ->> 'faculty_id', '')::uuid;
      v_dep := nullif(x ->> 'department_id', '')::uuid;
      v_shirt := nullif(x ->> 'shirt_number', '')::int;
    exception when others then
      raise exception 'Player %: some details are invalid', i using errcode = 'EK422';
    end;
    if v_pid is null then
      raise exception 'Player %: some details are invalid', i using errcode = 'EK422';
    end if;
    if char_length(btrim(coalesce(x ->> 'full_name', ''))) not between 2 and 80 then
      raise exception 'Player %: enter the full name', i using errcode = 'EK422';
    end if;
    v_key := private.normalise_student_id(x ->> 'matric_number');
    if v_key is null or char_length(v_key) not between 3 and 40 then
      raise exception 'Player %: enter the matriculation number', i using errcode = 'EK422';
    end if;
    v_fac_name := null;
    if v_team_fac_name is not null then
      -- Typed faculty: every player is recorded under it.
      v_fac := null;
      v_dep := null;
      v_fac_name := v_team_fac_name;
    elsif v_fac is null or not exists (select 1 from public.faculties where id = v_fac) then
      raise exception 'Player %: choose the faculty', i using errcode = 'EK422';
    end if;
    if v_dep is not null and not exists (select 1 from public.departments where id = v_dep and faculty_id = v_fac) then
      raise exception 'Player %: the department does not belong to that faculty', i using errcode = 'EK422';
    end if;
    if v_dep is null and exists (select 1 from public.departments where faculty_id = v_fac) then
      raise exception 'Player %: choose the department', i using errcode = 'EK422';
    end if;
    v_dep_name := nullif(regexp_replace(btrim(coalesce(x ->> 'department_name', '')), '\s+', ' ', 'g'), '');
    if v_dep is null and not exists (select 1 from public.departments where faculty_id = v_fac)
       and (v_dep_name is null or char_length(v_dep_name) not between 2 and 80) then
      raise exception 'Player %: enter the department', i using errcode = 'EK422';
    end if;
    if v_dep is not null then
      v_dep_name := null;
    end if;
    -- Faculty teams: every player studies in the faculty represented (admins verify).
    if v_team_kind = 'FACULTY' and v_team_fac is not null and v_fac <> v_team_fac then
      raise exception 'Player %: must be a student of % (the faculty this team represents)', i,
        (select name from public.faculties where id = v_team_fac) using errcode = 'EK422';
    end if;
    if v_shirt is null or v_shirt not between 1 and 99 then
      raise exception 'Player %: enter a jersey number (1–99)', i using errcode = 'EK422';
    end if;
    if v_shirt = any (v_shirts) then
      raise exception 'Player %: jersey number % is used twice', i, v_shirt using errcode = 'EK409';
    end if;
    v_shirts := v_shirts || v_shirt;
    v_pos := upper(coalesce(nullif(x ->> 'position', ''), 'OTHER'));
    if v_pos not in ('GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST', 'OTHER') then
      raise exception 'Player %: choose a valid position', i using errcode = 'EK422';
    end if;
    if coalesce((x ->> 'captain')::boolean, false) then
      v_captains := v_captains + 1;
      if v_captains > 1 then
        raise exception 'Choose only one captain' using errcode = 'EK422';
      end if;
    end if;
    v_photo := nullif(x ->> 'photo_path', '');
    v_doc := nullif(x ->> 'id_path', '');
    if w.require_documents and (v_photo is null or v_photo !~ ('^' || v_id || '/' || v_pid || '/photo\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'registration-documents' and o.name = v_photo)) then
      raise exception 'Player %: upload a passport photograph', i using errcode = 'EK422';
    end if;
    if w.require_documents and (v_doc is null or v_doc !~ ('^' || v_id || '/' || v_pid || '/id\.(jpg|png|webp|pdf)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'registration-documents' and o.name = v_doc)) then
      raise exception 'Player %: upload a student ID card, course form or admission letter', i using errcode = 'EK422';
    end if;
    if not w.require_documents then
      v_photo := null;
      v_doc := null;
    end if;
    if exists (select 1 from public.registration_players where registration_id = v_id and matric_key = v_key) then
      raise exception 'Player %: this matriculation number appears twice in the squad', i using errcode = 'EK409';
    end if;
    if exists (select 1 from public.registration_players where competition_id = c.id and matric_key = v_key
               and status not in ('REJECTED', 'WITHDRAWN')) then
      raise exception 'Player %: this matriculation number is already on another application for %. Please contact the Sports Directorate.', i, c.name
        using errcode = 'EK409';
    end if;
    insert into public.registration_players (id, registration_id, competition_id, full_name, matric_number, faculty_id,
      department_id, level, preferred_position, team_id, passport_photo_path, student_id_document_path, sort_order,
      shirt_number, is_captain, department_name, faculty_name)
    values (v_pid, v_id, c.id, regexp_replace(btrim(x ->> 'full_name'), '\s+', ' ', 'g'), btrim(x ->> 'matric_number'), v_fac, v_dep,
      'OTHER', v_pos, v_team, v_photo, v_doc, i, v_shirt, coalesce((x ->> 'captain')::boolean, false), v_dep_name, v_fac_name);
  end loop;

  perform private.registration_event(v_id, null, null, 'UNDER_REVIEW', null);
  perform private.audit('REGISTRATION_SUBMITTED', 'registration', v_id, null, null, null,
    jsonb_build_object('reference', v_ref, 'competition', c.name, 'players', v_n,
      'team', coalesce((select name from public.teams where id = v_team), v_proposed ->> 'name'), 'new_team', v_team is null));
  return jsonb_build_object('reference', v_ref, 'status', 'UNDER_REVIEW', 'players', v_n, 'competition', c.name,
    'team', coalesce((select name from public.teams where id = v_team), v_proposed ->> 'name'), 'submitted_at', now());
exception
  when check_violation then
    raise exception 'Some details are invalid. Please review the form.' using errcode = 'EK422';
  when unique_violation then
    raise exception 'A matriculation number is already on another application for this competition. Please contact the Sports Directorate.'
      using errcode = 'EK409';
end $$;

create or replace function public.admin_registration_detail(p_registration_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.registrations where id = p_registration_id) then
    raise exception 'Registration not found' using errcode = 'EK404';
  end if;
  return (select jsonb_build_object(
    'id', r.id, 'reference', r.reference, 'type', r.submission_type, 'status', r.status, 'status_reason', r.status_reason,
    'source', r.source, 'created_by', (select display_name from public.profiles where id = r.created_by),
    'submitted_at', r.submitted_at, 'reviewed_at', r.reviewed_at,
    'reviewed_by', (select display_name from public.profiles where id = r.reviewed_by),
    'admin_notes', r.admin_notes,
    'submitter', jsonb_build_object('name', r.submitter_name, 'phone', r.submitter_phone, 'email', r.submitter_email),
    'window', jsonb_build_object('id', w.id, 'title', w.title, 'slug', w.slug, 'application_mode', w.application_mode,
      'min_squad', w.min_squad, 'max_squad', w.max_squad),
    'competition', jsonb_build_object('id', c.id, 'name', c.name, 'short_name', c.short_name),
    'season', jsonb_build_object('id', se.id, 'name', se.name),
    'team', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name, 'short_name', t.short_name) end,
    'proposed_team', case when r.proposed_team is null then null else r.proposed_team || jsonb_build_object(
      'faculty', coalesce((select name from public.faculties where id = nullif(r.proposed_team ->> 'faculty_id', '')::uuid),
        r.proposed_team ->> 'faculty_name'),
      'faculty_typed', r.proposed_team ->> 'faculty_name' is not null,
      'department', (select name from public.departments where id = nullif(r.proposed_team ->> 'department_id', '')::uuid),
      'similar', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name)) from public.teams x
        where private.similar_team_name(lower(x.name), lower(r.proposed_team ->> 'name'))), '[]'::jsonb)) end,
    'rules', (select jsonb_build_object('id', cr.id, 'version', cr.version, 'published_at', cr.published_at)
      from public.competition_rules cr where cr.id = r.rules_id),
    'faculty', coalesce((select jsonb_build_object('id', f.id, 'name', f.name) from public.faculties f where f.id = private.application_faculty(r)),
      case when r.proposed_team ->> 'faculty_name' is not null then jsonb_build_object('id', null, 'name', r.proposed_team ->> 'faculty_name') end),
    'max_entries_per_faculty', w.max_entries_per_faculty,
    -- Other live applications in this window for the same faculty (duplicate faculty entries).
    'faculty_conflicts', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'status', o.status,
        'team', coalesce((select name from public.teams where id = o.team_id), o.proposed_team ->> 'name')) order by o.submitted_at)
      from public.registrations o
      where o.registration_window_id = r.registration_window_id and o.id <> r.id
        and o.status not in ('REJECTED', 'WITHDRAWN', 'DRAFT')
        and (private.application_faculty(o) = private.application_faculty(r)
             or lower(o.proposed_team ->> 'faculty_name') = lower(r.proposed_team ->> 'faculty_name'))), '[]'::jsonb),
    'players', coalesce((select jsonb_agg(jsonb_build_object(
        'id', rp.id, 'full_name', rp.full_name, 'matric_number', rp.matric_number, 'level', rp.level,
        'phone', rp.phone_number, 'position', rp.preferred_position, 'status', rp.status, 'status_reason', rp.status_reason,
        'shirt_number', rp.shirt_number, 'captain', rp.is_captain,
        'faculty', case when f.id is null then jsonb_build_object('id', null, 'name', rp.faculty_name)
          else jsonb_build_object('id', f.id, 'name', f.name) end,
        'department', case when d.id is not null then jsonb_build_object('id', d.id, 'name', d.name)
          when rp.department_name is not null then jsonb_build_object('id', null, 'name', rp.department_name) end,
        'team', case when pt.id is null then null else jsonb_build_object('id', pt.id, 'name', pt.name, 'short_name', pt.short_name) end,
        'photo_path', rp.passport_photo_path, 'id_path', rp.student_id_document_path,
        'duplicates', private.registration_duplicates(rp.id),
        'official_player', case when rp.official_player_id is null then null else jsonb_build_object(
          'id', rp.official_player_id, 'name', (select display_name from public.players where id = rp.official_player_id)) end,
        'screening', (select jsonb_build_object('id', s.id, 'status', s.status, 'decided_at', s.decided_at)
          from public.player_screenings s where s.id = rp.screening_id))
        order by rp.sort_order)
      from public.registration_players rp
      left join public.faculties f on f.id = rp.faculty_id
      left join public.departments d on d.id = rp.department_id
      left join public.teams pt on pt.id = rp.team_id
      where rp.registration_id = r.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object(
        'from', e.from_status, 'to', e.to_status, 'reason', e.reason, 'at', e.created_at,
        'player', (select full_name from public.registration_players where id = e.registration_player_id),
        'by', (select display_name from public.profiles where id = e.actor_id)) order by e.created_at desc)
      from public.registration_events e where e.registration_id = r.id), '[]'::jsonb))
  from public.registrations r
  join public.registration_windows w on w.id = r.registration_window_id
  join public.competitions c on c.id = r.competition_id
  join public.seasons se on se.id = r.season_id
  left join public.teams t on t.id = r.team_id
  where r.id = p_registration_id);
end $$;

revoke all on function public.service_submit_team_application(jsonb, text) from public, anon, authenticated;
grant execute on function public.service_submit_team_application(jsonb, text) to service_role;
