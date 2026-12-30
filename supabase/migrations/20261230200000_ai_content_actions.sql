-- AI usage log: name the Content Studio's requests (captions and video
-- descriptions, announcement wording, player spotlights). Additive: no rows,
-- columns, grants or policies change. Safe to run more than once. The site
-- works without it; until it is applied, these requests are logged, and
-- limited, as "generate".
alter table public.news_ai_usage drop constraint if exists news_ai_usage_action_check;
alter table public.news_ai_usage add constraint news_ai_usage_action_check
  check (action in ('generate', 'transform', 'fixtures', 'squad', 'caption', 'announcement', 'spotlight'));
