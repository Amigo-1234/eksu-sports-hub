-- Admin-managed crests and homepage countdown. Additive only.
--
-- 1. teams.crest_path: an uploaded crest in the public news-media bucket
--    (crests/<team id>/<random>.png). Teams are already public-read and
--    admin-write, so the new column follows the same rules. Uploads are done
--    by the Next.js server with the secret key after an ADMIN check.
-- 2. site_settings: small public settings edited from the dashboard. Today only
--    'featured_match' (the homepage countdown banner). Public read; ADMIN write.

alter table public.teams add column if not exists crest_path text;
alter table public.teams drop constraint if exists teams_crest_path_format;
alter table public.teams add constraint teams_crest_path_format
  check (crest_path is null or crest_path ~ '^crests/[0-9a-f-]{36}/[A-Za-z0-9_-]{8,64}\.png$');

create table if not exists public.site_settings (
  key text primary key check (key in ('featured_match')),
  value jsonb not null check (jsonb_typeof(value) in ('object', 'null')),
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;
alter table public.site_settings force row level security;

revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

drop policy if exists "site settings are public" on public.site_settings;
create policy "site settings are public" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "admins write site settings" on public.site_settings;
create policy "admins write site settings" on public.site_settings for all to authenticated
  using (private.has_role('ADMIN')) with check (private.has_role('ADMIN'));
