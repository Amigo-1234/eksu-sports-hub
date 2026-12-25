-- Announcement cards: drafts for the admin Announcement Card designer
-- (Admin → Announcement Cards). Admins only; every change is audited.
-- The card's text and options live in `content` (title, body, bullets, date, …).

create table if not exists public.announcement_cards (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' check (char_length(title) <= 140),
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 24000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists announcement_cards_updated_idx on public.announcement_cards (updated_at desc);

drop trigger if exists announcement_cards_touch on public.announcement_cards;
create trigger announcement_cards_touch before update on public.announcement_cards
  for each row execute function private.touch_updated_at();
drop trigger if exists audit_admin_change on public.announcement_cards;
create trigger audit_admin_change after insert or update or delete on public.announcement_cards
  for each row execute function private.audit_admin_change();

alter table public.announcement_cards enable row level security;
alter table public.announcement_cards force row level security;
revoke all on public.announcement_cards from anon, authenticated;
grant select, insert, update, delete on public.announcement_cards to authenticated;

drop policy if exists "admins read announcement cards" on public.announcement_cards;
create policy "admins read announcement cards" on public.announcement_cards for select to authenticated
  using (private.has_role('ADMIN'));
drop policy if exists "admins insert announcement cards" on public.announcement_cards;
create policy "admins insert announcement cards" on public.announcement_cards for insert to authenticated
  with check (private.has_role('ADMIN'));
drop policy if exists "admins update announcement cards" on public.announcement_cards;
create policy "admins update announcement cards" on public.announcement_cards for update to authenticated
  using (private.has_role('ADMIN')) with check (private.has_role('ADMIN'));
drop policy if exists "admins delete announcement cards" on public.announcement_cards;
create policy "admins delete announcement cards" on public.announcement_cards for delete to authenticated
  using (private.has_role('ADMIN'));
