-- Media Centre tables: force row level security, like every other public table.
-- Additive and safe: policies are unchanged, and the security-definer functions
-- run as a role that bypasses RLS, exactly as for the other tables.
alter table public.media_rep_teams force row level security;
alter table public.media_items force row level security;
alter table public.media_item_events force row level security;
