-- AI usage log: name the two new kinds of request (fixtures or a team list read
-- from a picture). Additive: no rows, columns, grants or policies change.
-- Safe to run more than once. The site works without it; until it is applied,
-- these requests are logged, and limited, as "generate".
alter table public.news_ai_usage drop constraint if exists news_ai_usage_action_check;
alter table public.news_ai_usage add constraint news_ai_usage_action_check
  check (action in ('generate', 'transform', 'fixtures', 'squad'));
