-- Fast existence check for public player profile addresses (used by proxy,
-- before the page streams, so missing/hidden players get a real HTTP 404).
-- Additive and read-only. Same eligibility as public_player_profile (the
-- private.public_player_roster rule). Returns at most two rows: a short key
-- shared by two public players is ambiguous and must not resolve.
--
-- p_key: the id part of /players/<name>-<key>: 8 hex characters or a full uuid.
-- prefix_shared: another public player starts with the same 8 characters, so
-- this player's canonical address uses the full id.
create or replace function public.public_player_lookup(p_key text)
returns table (player_id uuid, player_name text, prefix_shared boolean)
language sql stable security definer set search_path = '' as $$
  with k as (
    select lower(btrim(coalesce(p_key, ''))) as key
  ),
  roster as (
    select distinct on (r.player_id) r.player_id, r.player_name
    from private.public_player_roster() r
    order by r.player_id, r.player_name
  )
  select r.player_id, r.player_name,
    (select count(*) from roster x where left(x.player_id::text, 8) = left(r.player_id::text, 8)) > 1
  from k, roster r
  where (k.key ~ '^[0-9a-f]{8}$' and left(r.player_id::text, 8) = k.key)
     or (k.key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and r.player_id::text = k.key)
  order by r.player_id
  limit 2
$$;
revoke all on function public.public_player_lookup(text) from public;
grant execute on function public.public_player_lookup(text) to anon, authenticated;
