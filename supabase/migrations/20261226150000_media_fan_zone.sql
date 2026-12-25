-- Likes and comments on Media Centre posts, using the existing Fan Zone (same
-- device sign-in, rate limits, link ban, reports and moderation as matches and
-- news). Additive: 'media' becomes a third kind of target; its id is the post's.

alter table public.fan_reactions drop constraint fan_reactions_target_kind_check;
alter table public.fan_reactions add constraint fan_reactions_target_kind_check check (target_kind in ('match', 'news', 'media'));
alter table public.fan_comments drop constraint fan_comments_target_kind_check;
alter table public.fan_comments add constraint fan_comments_target_kind_check check (target_kind in ('match', 'news', 'media'));

create or replace function private.fan_target_ok(p_kind text, p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'match' then p_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                      and private.match_is_public(p_id::uuid)
    when 'news' then p_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(p_id) between 3 and 100
    when 'media' then p_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                      and exists (select 1 from public.media_items i where i.id = p_id::uuid and i.status = 'PUBLISHED')
    else false end $$;

-- Totals for a page of posts in one call (the feed shows up to 20).
create or replace function public.service_media_counts(p_ids uuid[], p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_device uuid := private.fan_device_or_null(p_token);
begin
  if cardinality(p_ids) > 20 then raise exception 'Too many posts' using errcode = 'EK422'; end if;
  return (select coalesce(jsonb_object_agg(i.id, jsonb_build_object(
      'likes', (select count(*) from public.fan_reactions r where r.target_kind = 'media' and r.target_id = i.id::text),
      'liked', exists (select 1 from public.fan_reactions r where r.target_kind = 'media' and r.target_id = i.id::text and r.device_id = v_device),
      'comments', (select count(*) from public.fan_comments c where c.target_kind = 'media' and c.target_id = i.id::text and c.hidden_at is null
        and (c.parent_id is null or exists (select 1 from public.fan_comments p where p.id = c.parent_id and p.hidden_at is null))))), '{}'::jsonb)
    from public.media_items i where i.id = any (p_ids) and i.status = 'PUBLISHED');
end $$;
revoke all on function public.service_media_counts(uuid[], text) from public, anon, authenticated;
grant execute on function public.service_media_counts(uuid[], text) to service_role;

-- Deleting a post takes its likes and comments with it (unpublishing keeps them).
create or replace function private.media_item_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.fan_reactions where target_kind = 'media' and target_id = old.id::text;
  delete from public.fan_comments where target_kind = 'media' and target_id = old.id::text;
  return null;
end $$;
revoke all on function private.media_item_deleted() from public, anon, authenticated;
drop trigger if exists media_item_deleted on public.media_items;
create trigger media_item_deleted after delete on public.media_items for each row execute function private.media_item_deleted();
