-- Competition team applications (VC Cup and future competitions). Additive.
--
-- Builds on the existing registration intake (windows, references, history,
-- duplicate checks, status lookup) and adds, per registration window:
--   * application mode: any eligible team may apply (not only teams already
--     entered), optionally as a NEW team that stays pending until approved;
--   * eligible team kinds, squad limits, documents on/off, fee note,
--     "show approved teams" switch;
-- plus versioned competition rules that applicants must accept (the accepted
-- version is recorded), jersey numbers and captain on roster entries, an
-- APPROVED status, and one transaction-safe approval that links or creates
-- the team, enters it in the competition and builds its squad — no fixtures,
-- no standings. Screening plays no part (switched off earlier).
-- Existing windows behave exactly as before (application_mode defaults off).

-- ── 1. Statuses: see the previous migration (registration_approved_status) ──

-- ── 2. Window settings ─────────────────────────────────────────────────────
alter table public.registration_windows
  add column if not exists application_mode boolean not null default false,
  add column if not exists eligible_kinds text[] not null default '{FACULTY,DEPARTMENT,OTHER}',
  add column if not exists allow_new_teams boolean not null default false,
  add column if not exists min_squad smallint,
  add column if not exists max_squad smallint,
  add column if not exists require_documents boolean not null default false,
  add column if not exists fee_note text not null default '',
  add column if not exists show_participants boolean not null default false,
  -- Approved entries allowed per faculty (null = not confirmed yet: no limit, duplicates are only flagged).
  add column if not exists max_entries_per_faculty smallint;
alter table public.registration_windows drop constraint if exists registration_windows_application_settings;
alter table public.registration_windows add constraint registration_windows_application_settings check (
  cardinality(eligible_kinds) between 1 and 3
  and eligible_kinds <@ array['FACULTY', 'DEPARTMENT', 'OTHER']
  and (min_squad is null or min_squad between 1 and 60)
  and (max_squad is null or max_squad between 1 and 60)
  and (min_squad is null or max_squad is null or min_squad <= max_squad)
  and char_length(fee_note) <= 500
  and (max_entries_per_faculty is null or max_entries_per_faculty between 1 and 20));

-- ── 3. Versioned competition rules ─────────────────────────────────────────
create table if not exists public.competition_rules (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  version integer not null check (version >= 1),
  body text not null check (char_length(btrim(body)) between 1 and 30000),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED')),
  published_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competition_id, version),
  check ((status = 'PUBLISHED') = (published_at is not null))
);
create trigger competition_rules_touch before update on public.competition_rules
  for each row execute function private.touch_updated_at();
create trigger audit_admin_change after insert or update or delete on public.competition_rules
  for each row execute function private.audit_admin_change();

-- A published version is what applicants accepted: it can never be edited or deleted.
create or replace function private.guard_published_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'PUBLISHED' then
    raise exception 'Published rules cannot be changed. Create a new version instead.' using errcode = 'EK409';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger competition_rules_published_lock before update or delete on public.competition_rules
  for each row execute function private.guard_published_rules();
revoke all on function private.guard_published_rules() from public, anon, authenticated;

alter table public.competition_rules enable row level security;
alter table public.competition_rules force row level security;
revoke all on public.competition_rules from anon, authenticated;
grant select, insert, update, delete on public.competition_rules to authenticated;
create policy "admins read rules" on public.competition_rules for select to authenticated using (private.has_role('ADMIN'));
create policy "admins write rules" on public.competition_rules for insert to authenticated with check (private.has_role('ADMIN'));
create policy "admins edit rules" on public.competition_rules for update to authenticated
  using (private.has_role('ADMIN')) with check (private.has_role('ADMIN'));
create policy "admins delete rules" on public.competition_rules for delete to authenticated using (private.has_role('ADMIN'));

-- Latest published rules of a competition (public), or null.
create or replace function public.public_competition_rules(p_competition_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'version', r.version, 'body', r.body, 'published_at', r.published_at)
  from public.competition_rules r
  join public.competitions c on c.id = r.competition_id and c.status <> 'ARCHIVED'
  where r.competition_id = p_competition_id and r.status = 'PUBLISHED'
  order by r.version desc limit 1;
$$;

-- ── 4. Applications: new teams, accepted rules, jersey numbers, captain ────
alter table public.registrations
  add column if not exists rules_id uuid references public.competition_rules (id) on delete restrict,
  add column if not exists proposed_team jsonb;
alter table public.registrations drop constraint if exists registrations_check;
alter table public.registrations drop constraint if exists registrations_team_or_proposed;
alter table public.registrations add constraint registrations_team_or_proposed
  check (submission_type <> 'TEAM_ROSTER' or team_id is not null or proposed_team is not null);

alter table public.registration_players alter column team_id drop not null;
alter table public.registration_players
  add column if not exists shirt_number smallint check (shirt_number between 1 and 99),
  add column if not exists is_captain boolean not null default false,
  -- Typed department, for faculties without a department list (identification only).
  add column if not exists department_name text check (department_name is null or char_length(department_name) between 2 and 80);

-- One live entry per student per competition (approved ones included).
drop index if exists public.registration_players_active_unique;
create unique index registration_players_active_unique on public.registration_players (competition_id, matric_key)
  where status not in ('REJECTED', 'WITHDRAWN');

create index if not exists registrations_proposed_name_idx on public.registrations (registration_window_id, lower(proposed_team ->> 'name'))
  where proposed_team is not null;

-- The faculty an application represents: its team's, or the proposed team's.
create or replace function private.application_faculty(r public.registrations)
returns uuid language sql stable set search_path = '' as $$
  select coalesce((select t.faculty_id from public.teams t where t.id = r.team_id),
                  nullif(r.proposed_team ->> 'faculty_id', '')::uuid);
$$;

-- ── 5. Public portal reads ─────────────────────────────────────────────────
-- Phase of a window for the public: open now, opening later, or closed.
create or replace function private.window_phase(w public.registration_windows)
returns text language sql stable set search_path = '' as $$
  select case
    when w.status = 'OPEN' and private.window_is_open(w) then 'open'
    when w.status = 'OPEN' and w.opens_at > now() then 'soon'
    else 'closed' end;
$$;

-- Every public window (OPEN or CLOSED; DRAFT and ARCHIVED stay private).
create or replace function public.public_registration_portal()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', w.id, 'slug', w.slug, 'title', w.title, 'opens_at', w.opens_at, 'closes_at', w.closes_at,
      'phase', private.window_phase(w), 'application_mode', w.application_mode,
      'allow_player', w.allow_player_self_registration, 'allow_team', w.allow_team_registration,
      'eligible_kinds', w.eligible_kinds, 'allow_new_teams', w.allow_new_teams,
      'min_squad', w.min_squad, 'max_squad', w.max_squad, 'fee_note', w.fee_note,
      'show_participants', w.show_participants,
      'has_rules', exists (select 1 from public.competition_rules r where r.competition_id = c.id and r.status = 'PUBLISHED'),
      'competition', jsonb_build_object('id', c.id, 'name', c.name, 'short_name', c.short_name),
      'season', jsonb_build_object('id', s.id, 'name', s.name))
    order by (private.window_phase(w) = 'open') desc, (private.window_phase(w) = 'soon') desc, w.closes_at nulls last, w.title), '[]'::jsonb)
  from public.registration_windows w
  join public.competitions c on c.id = w.competition_id and c.status <> 'ARCHIVED'
  join public.seasons s on s.id = w.season_id
  where w.status in ('OPEN', 'CLOSED');
$$;

-- What the team-application form needs (application-mode windows only; public, no personal data).
create or replace function public.public_team_application(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', w.id, 'slug', w.slug, 'title', w.title, 'opens_at', w.opens_at, 'closes_at', w.closes_at,
    'phase', private.window_phase(w), 'instructions', w.instructions,
    'eligible_kinds', w.eligible_kinds, 'allow_new_teams', w.allow_new_teams,
    'min_squad', w.min_squad, 'max_squad', w.max_squad, 'require_documents', w.require_documents,
    'fee_note', w.fee_note, 'show_participants', w.show_participants,
    'competition', jsonb_build_object('id', c.id, 'name', c.name, 'short_name', c.short_name, 'category', c.category),
    'season', jsonb_build_object('id', s.id, 'name', s.name),
    'rules', public.public_competition_rules(c.id),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'short_name', t.short_name, 'code', t.code,
        'kind', t.kind, 'color', t.color_primary, 'faculty_id', t.faculty_id,
        'applied', exists (select 1 from public.registrations r where r.registration_window_id = w.id and r.team_id = t.id
                           and r.status not in ('REJECTED', 'WITHDRAWN', 'DRAFT'))) order by t.name)
      from public.teams t where t.active and t.kind::text = any (w.eligible_kinds)), '[]'::jsonb),
    'participants', case when w.show_participants then coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
      from public.registrations r join public.teams t on t.id = r.team_id
      where r.registration_window_id = w.id and r.status = 'APPROVED'), '[]'::jsonb) else '[]'::jsonb end,
    'faculties', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'code', f.code,
        'departments', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.name)
          from public.departments d where d.faculty_id = f.id), '[]'::jsonb)) order by f.name)
      from public.faculties f), '[]'::jsonb))
  from public.registration_windows w
  join public.competitions c on c.id = w.competition_id and c.status <> 'ARCHIVED'
  join public.seasons s on s.id = w.season_id
  where w.slug = lower(btrim(p_slug)) and w.application_mode and w.status in ('OPEN', 'CLOSED');
$$;

-- ── 6. Submit a team application (server only) ─────────────────────────────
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
    if v_kind in ('FACULTY', 'DEPARTMENT') and (v_nt_fac is null or not exists (select 1 from public.faculties where id = v_nt_fac)) then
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
      'faculty_id', v_nt_fac, 'department_id', case when v_kind = 'DEPARTMENT' then v_nt_dep end,
      'manager', nullif(left(btrim(coalesce(nt ->> 'manager', '')), 80), ''),
      'captain', nullif(left(btrim(coalesce(nt ->> 'captain', '')), 80), ''));
    v_team_kind := v_kind;
    v_team_fac := v_nt_fac;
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
    if v_fac is null or not exists (select 1 from public.faculties where id = v_fac) then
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
      shirt_number, is_captain, department_name)
    values (v_pid, v_id, c.id, regexp_replace(btrim(x ->> 'full_name'), '\s+', ' ', 'g'), btrim(x ->> 'matric_number'), v_fac, v_dep,
      'OTHER', v_pos, v_team, v_photo, v_doc, i, v_shirt, coalesce((x ->> 'captain')::boolean, false), v_dep_name);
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

-- ── 7. Status lookup: team name for new teams, correction reason ──────────
create or replace function public.service_registration_status(p_reference text, p_phone text, p_rate_key text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.registrations; v_phone text := private.phone_key(p_phone); v_name text; v_match boolean;
begin
  if not private.rate_hit('register-status', p_rate_key, 20, 600) then
    raise exception 'Too many lookups. Please wait a few minutes and try again.' using errcode = 'EK429';
  end if;
  select * into r from public.registrations where reference = upper(btrim(coalesce(p_reference, '')));
  v_match := found and v_phone is not null and char_length(v_phone) = 10;
  if v_match and private.phone_key(r.submitter_phone) = v_phone then
    v_name := r.submitter_name;
  elsif v_match then
    select full_name into v_name from public.registration_players
    where registration_id = r.id and private.phone_key(phone_number) = v_phone order by sort_order limit 1;
    v_match := v_name is not null;
  end if;
  if not v_match then
    return null;
  end if;
  return jsonb_build_object(
    'reference', r.reference,
    'competition', (select name from public.competitions where id = r.competition_id),
    'season', (select name from public.seasons where id = r.season_id),
    'team', coalesce((select name from public.teams where id = r.team_id), r.proposed_team ->> 'name'),
    'new_team', r.team_id is null and r.proposed_team is not null,
    'type', r.submission_type,
    'status', r.status,
    -- What to correct is shown to the applicant; a rejection reason stays private.
    'changes_requested', case when r.status = 'NEEDS_CORRECTION' then r.status_reason end,
    'submitted_at', r.submitted_at,
    'players', (select count(*) from public.registration_players where registration_id = r.id),
    'name', v_name);
end $$;

-- Rough "same team?" check for the admin: equal ignoring spaces/punctuation, or one name contains the other.
create or replace function private.similar_team_name(a text, b text)
returns boolean language sql immutable set search_path = '' as $$
  select regexp_replace(a, '[^a-z0-9]', '', 'g') = regexp_replace(b, '[^a-z0-9]', '', 'g')
      or (char_length(a) >= 4 and char_length(b) >= 4 and (position(a in b) > 0 or position(b in a) > 0));
$$;
revoke all on function private.similar_team_name(text, text) from public, anon, authenticated;

-- ── 8. Admin detail: new teams, jersey numbers, captain, accepted rules ────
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
      'faculty', (select name from public.faculties where id = nullif(r.proposed_team ->> 'faculty_id', '')::uuid),
      'department', (select name from public.departments where id = nullif(r.proposed_team ->> 'department_id', '')::uuid),
      'similar', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name)) from public.teams x
        where private.similar_team_name(lower(x.name), lower(r.proposed_team ->> 'name'))), '[]'::jsonb)) end,
    'rules', (select jsonb_build_object('id', cr.id, 'version', cr.version, 'published_at', cr.published_at)
      from public.competition_rules cr where cr.id = r.rules_id),
    'faculty', (select jsonb_build_object('id', f.id, 'name', f.name) from public.faculties f where f.id = private.application_faculty(r)),
    'max_entries_per_faculty', w.max_entries_per_faculty,
    -- Other live applications in this window for the same faculty (duplicate faculty entries).
    'faculty_conflicts', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'status', o.status,
        'team', coalesce((select name from public.teams where id = o.team_id), o.proposed_team ->> 'name')) order by o.submitted_at)
      from public.registrations o
      where o.registration_window_id = r.registration_window_id and o.id <> r.id
        and o.status not in ('REJECTED', 'WITHDRAWN', 'DRAFT')
        and private.application_faculty(o) = private.application_faculty(r)), '[]'::jsonb),
    'players', coalesce((select jsonb_agg(jsonb_build_object(
        'id', rp.id, 'full_name', rp.full_name, 'matric_number', rp.matric_number, 'level', rp.level,
        'phone', rp.phone_number, 'position', rp.preferred_position, 'status', rp.status, 'status_reason', rp.status_reason,
        'shirt_number', rp.shirt_number, 'captain', rp.is_captain,
        'faculty', jsonb_build_object('id', f.id, 'name', f.name),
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
      join public.faculties f on f.id = rp.faculty_id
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

-- ── 9. Approve: link or create the team, enter it, build the squad ─────────
create or replace function private.team_slug(p_name text)
returns text language plpgsql stable set search_path = '' as $$
declare base text := trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g')); s text; n int := 1;
begin
  if base = '' then base := 'team'; end if;
  base := left(base, 50);
  s := base;
  while exists (select 1 from public.teams where slug = s) loop
    n := n + 1;
    s := base || '-' || n;
  end loop;
  return s;
end $$;

create or replace function private.team_code(p_name text)
returns text language sql immutable set search_path = '' as $$
  select left(coalesce(nullif(upper(
    case when array_length(regexp_split_to_array(btrim(p_name), '\s+'), 1) >= 2
      then (select string_agg(left(w, 1), '') from unnest(regexp_split_to_array(regexp_replace(btrim(p_name), '[^A-Za-z0-9 ]', '', 'g'), '\s+')) w)
      else regexp_replace(p_name, '[^A-Za-z0-9]', '', 'g') end), ''), 'TM'), 4)
    || case when char_length(regexp_replace(p_name, '[^A-Za-z0-9]', '', 'g')) < 2 then 'X' else '' end;
$$;

create or replace function public.admin_approve_registration(p_registration_id uuid, p_link_team_id uuid default null, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations; c public.competitions; v_team uuid; v_squad uuid; rp record; v_player uuid;
  v_stage uuid; v_made int := 0; v_kept int := 0; v_holder text; v_pos text; v_name text; v_created boolean := false;
begin
  perform private.require_admin();
  -- Row lock: two admins approving at once cannot both create the team or the players.
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'Registration not found' using errcode = 'EK404';
  end if;
  if r.status = 'APPROVED' then
    raise exception 'This application is already approved' using errcode = 'EK409';
  end if;
  if r.status not in ('SUBMITTED', 'UNDER_REVIEW', 'NEEDS_CORRECTION') then
    raise exception 'Only submitted applications can be approved (this one is %)', lower(replace(r.status::text, '_', ' ')) using errcode = 'EK409';
  end if;
  if r.submission_type <> 'TEAM_ROSTER' then
    raise exception 'Use the player registration review for individual registrations' using errcode = 'EK422';
  end if;
  select * into c from public.competitions where id = r.competition_id;
  if c.status = 'ARCHIVED' then
    raise exception 'That competition is archived' using errcode = 'EK409';
  end if;
  if not exists (select 1 from public.registration_players where registration_id = r.id and status = 'SUBMITTED') then
    raise exception 'There are no players left to approve' using errcode = 'EK409';
  end if;
  -- Entries per faculty, once confirmed (counts approved applications in this window).
  declare v_limit smallint; v_fac uuid := private.application_faculty(r);
  begin
    select max_entries_per_faculty into v_limit from public.registration_windows where id = r.registration_window_id;
    if v_limit is not null and v_fac is not null and (select count(*) from public.registrations o
        where o.registration_window_id = r.registration_window_id and o.status = 'APPROVED'
          and private.application_faculty(o) = v_fac) >= v_limit then
      raise exception '% already has % approved entr% (the limit for this competition)',
        (select name from public.faculties where id = v_fac), v_limit, case when v_limit = 1 then 'y' else 'ies' end using errcode = 'EK409';
    end if;
  end;

  -- Team: the applying team, an existing team the admin links, or a new one.
  v_team := coalesce(r.team_id, p_link_team_id);
  if v_team is not null then
    if not exists (select 1 from public.teams where id = v_team and active) then
      raise exception 'That team is not active' using errcode = 'EK422';
    end if;
  else
    if r.proposed_team is null then
      raise exception 'Choose the team to link this application to' using errcode = 'EK422';
    end if;
    v_name := r.proposed_team ->> 'name';
    if exists (select 1 from public.teams where lower(name) = lower(v_name)) then
      raise exception 'A team called % already exists. Link the application to it instead.', v_name using errcode = 'EK409';
    end if;
    insert into public.teams (sport_id, name, short_name, code, kind, category, faculty_id, department_id,
      color_primary, color_secondary, slug, active)
    values (c.sport_id, v_name, upper(left(v_name, 24)), private.team_code(v_name),
      (r.proposed_team ->> 'kind')::public.team_kind,
      coalesce(nullif(r.proposed_team ->> 'category', ''), c.category::text)::public.competition_category,
      nullif(r.proposed_team ->> 'faculty_id', '')::uuid, nullif(r.proposed_team ->> 'department_id', '')::uuid,
      '#761530', '#FFFFFF', private.team_slug(v_name), true)
    returning id into v_team;
    v_created := true;
  end if;

  -- Enter the team in the competition (first stage, if any). No fixtures, no standings.
  if not exists (select 1 from public.competition_entries where competition_id = c.id and team_id = v_team) then
    select id into v_stage from public.competition_stages where competition_id = c.id order by stage_order limit 1;
    insert into public.competition_entries (competition_id, stage_id, team_id) values (c.id, v_stage, v_team);
  end if;

  -- Season squad.
  select id into v_squad from public.squads where team_id = v_team and season_id = r.season_id;
  if v_squad is null then
    insert into public.squads (team_id, season_id) values (v_team, r.season_id) returning id into v_squad;
  end if;

  for rp in select * from public.registration_players where registration_id = r.id and status = 'SUBMITTED' order by sort_order loop
    -- The same student is never created twice: match on the normalised matric number.
    select pi.player_id into v_player from public.player_identities pi where pi.student_id_key = rp.matric_key;
    if v_player is null then
      insert into public.players (display_name, faculty_id, department_id, registered_by)
      values (rp.full_name, rp.faculty_id, rp.department_id, auth.uid()) returning id into v_player;
      insert into public.player_identities (player_id, student_id) values (v_player, btrim(rp.matric_number));
    end if;
    if exists (select 1 from public.squad_players where squad_id = v_squad and player_id = v_player and active) then
      v_kept := v_kept + 1;
    else
      select coalesce(p.display_name, 'another player') into v_holder from public.squad_players sp join public.players p on p.id = sp.player_id
      where sp.squad_id = v_squad and sp.active and sp.shirt_number = rp.shirt_number;
      if v_holder is not null then
        raise exception 'Jersey % is already worn by % in this squad. Ask the team to change it (Request changes).', rp.shirt_number, v_holder
          using errcode = 'EK409';
      end if;
      v_pos := case rp.preferred_position when 'GK' then 'GK' when 'CB' then 'DF' when 'LB' then 'DF' when 'RB' then 'DF'
        when 'DM' then 'MF' when 'CM' then 'MF' when 'AM' then 'MF' when 'LW' then 'FW' when 'RW' then 'FW' when 'ST' then 'FW' end;
      insert into public.squad_players (squad_id, player_id, shirt_number, position, is_captain)
      values (v_squad, v_player, rp.shirt_number, v_pos,
        rp.is_captain and not exists (select 1 from public.squad_players where squad_id = v_squad and active and is_captain));
      v_made := v_made + 1;
    end if;
    update public.registration_players set status = 'APPROVED', official_player_id = v_player, team_id = v_team, status_reason = null
    where id = rp.id;
    v_player := null;
    v_holder := null;
  end loop;

  update public.registrations set status = 'APPROVED', team_id = v_team, status_reason = null,
    reviewed_at = now(), reviewed_by = auth.uid(),
    admin_notes = case when coalesce(btrim(p_notes), '') = '' then admin_notes else btrim(admin_notes || E'\n' || btrim(p_notes)) end
  where id = r.id;
  perform private.registration_event(r.id, null, r.status::text, 'APPROVED', nullif(btrim(coalesce(p_notes, '')), ''));
  perform private.audit('REGISTRATION_APPROVED', 'registration', r.id, null, null, null,
    jsonb_build_object('team_id', v_team, 'team_created', v_created, 'players_added', v_made, 'players_already_in_squad', v_kept));
  return jsonb_build_object('team_id', v_team, 'team_created', v_created, 'players_added', v_made, 'players_already_in_squad', v_kept);
end $$;

-- ── 10. Admin: window settings ─────────────────────────────────────────────
create or replace function public.admin_set_window_application(p_window_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_kinds text[];
begin
  perform private.require_admin();
  v_kinds := array(select distinct upper(k) from jsonb_array_elements_text(coalesce(p -> 'eligible_kinds', '[]'::jsonb)) k);
  update public.registration_windows set
    application_mode = coalesce((p ->> 'application_mode')::boolean, application_mode),
    eligible_kinds = case when cardinality(v_kinds) > 0 then v_kinds else eligible_kinds end,
    allow_new_teams = coalesce((p ->> 'allow_new_teams')::boolean, allow_new_teams),
    min_squad = case when p ? 'min_squad' then nullif(p ->> 'min_squad', '')::smallint else min_squad end,
    max_squad = case when p ? 'max_squad' then nullif(p ->> 'max_squad', '')::smallint else max_squad end,
    require_documents = coalesce((p ->> 'require_documents')::boolean, require_documents),
    fee_note = case when p ? 'fee_note' then left(btrim(coalesce(p ->> 'fee_note', '')), 500) else fee_note end,
    show_participants = coalesce((p ->> 'show_participants')::boolean, show_participants),
    max_entries_per_faculty = case when p ? 'max_entries_per_faculty' then nullif(p ->> 'max_entries_per_faculty', '')::smallint
                                   else max_entries_per_faculty end
  where id = p_window_id;
  if not found then
    raise exception 'Registration window not found' using errcode = 'EK404';
  end if;
  perform private.audit('REGISTRATION_WINDOW_SETTINGS', 'registration_window', p_window_id, null, null, null, p);
exception
  when check_violation then
    raise exception 'Check the settings: squad limits 1–60 (minimum not above maximum), entries per faculty 1–20, at least one team kind' using errcode = 'EK422';
end $$;

-- Admin read of a window's application settings + its competition's rule versions.
create or replace function public.admin_window_application(p_window_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object(
    'id', w.id, 'application_mode', w.application_mode, 'eligible_kinds', to_jsonb(w.eligible_kinds),
    'allow_new_teams', w.allow_new_teams, 'min_squad', w.min_squad, 'max_squad', w.max_squad,
    'require_documents', w.require_documents, 'fee_note', w.fee_note, 'show_participants', w.show_participants,
    'max_entries_per_faculty', w.max_entries_per_faculty, 'competition_id', w.competition_id,
    'entries', (select count(*) from public.competition_entries e where e.competition_id = w.competition_id),
    'approved', (select count(*) from public.registrations r where r.registration_window_id = w.id and r.status = 'APPROVED'),
    'rules', coalesce((select jsonb_agg(jsonb_build_object('id', cr.id, 'version', cr.version, 'status', cr.status,
        'body', cr.body, 'published_at', cr.published_at, 'updated_at', cr.updated_at) order by cr.version desc)
      from public.competition_rules cr where cr.competition_id = w.competition_id), '[]'::jsonb))
  from public.registration_windows w where w.id = p_window_id);
end $$;

-- Approved teams of a window (admin export): no matriculation numbers.
create or replace function public.admin_approved_applications(p_window_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'reference', r.reference, 'team', t.name, 'kind', t.kind,
      'representative', r.submitter_name, 'phone', r.submitter_phone, 'email', r.submitter_email,
      'players', (select count(*) from public.registration_players rp where rp.registration_id = r.id and rp.status <> 'REJECTED'),
      'captain', (select rp.full_name from public.registration_players rp where rp.registration_id = r.id and rp.is_captain limit 1),
      'approved_at', r.reviewed_at) order by t.name)
    from public.registrations r join public.teams t on t.id = r.team_id
    where r.registration_window_id = p_window_id and r.status = 'APPROVED'), '[]'::jsonb);
end $$;

-- ── Grants ─────────────────────────────────────────────────────────────────
revoke all on function private.window_phase(public.registration_windows), private.team_slug(text), private.team_code(text),
  private.application_faculty(public.registrations)
  from public, anon, authenticated;
revoke all on function public.public_registration_portal(), public.public_team_application(text), public.public_competition_rules(uuid)
  from public;
grant execute on function public.public_registration_portal(), public.public_team_application(text), public.public_competition_rules(uuid)
  to anon, authenticated;
revoke all on function public.service_submit_team_application(jsonb, text) from public, anon, authenticated;
grant execute on function public.service_submit_team_application(jsonb, text) to service_role;
revoke all on function public.admin_approve_registration(uuid, uuid, text), public.admin_set_window_application(uuid, jsonb) from public, anon;
grant execute on function public.admin_approve_registration(uuid, uuid, text), public.admin_set_window_application(uuid, jsonb) to authenticated;
revoke all on function public.admin_window_application(uuid), public.admin_approved_applications(uuid) from public, anon;
grant execute on function public.admin_window_application(uuid), public.admin_approved_applications(uuid) to authenticated;
