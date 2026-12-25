-- Official publisher (EKSU Sports Hub), direct video uploads and who may use them.
begin;
\ir helpers.inc
select no_plan();

create table tests.u (k text primary key, id uuid);
grant select on tests.u to authenticated, anon;
insert into tests.u values ('admin', tests.make_user('pub-admin@example.test', array['ADMIN'])),
  ('rep', tests.make_user('pub-rep@example.test', array['MEDIA'])), ('op', tests.make_user('pub-op@example.test', array['OPERATOR']));
create function tests.u(p text) returns uuid language sql stable security definer as $$ select id from tests.u where k = p $$;
insert into public.media_rep_teams (user_id, team_id) values (tests.u('rep'), tests.home());
create table tests.item (k text primary key, id uuid);
grant all on tests.item to authenticated, anon;
create function tests.item(p text) returns uuid language sql stable security definer as $$ select id from tests.item where k = p $$;
create function tests.vpath(h text) returns text language sql stable security definer as $$ select 'admin/' || tests.u('admin') || '/' || repeat(h, 32) || '.mp4' $$;
grant execute on all functions in schema tests to anon, authenticated;
insert into storage.objects (bucket_id, name, owner_id, metadata) select 'media-videos', tests.vpath(h), tests.u('admin'), '{"size": 1000}' from unnest(array['a', 'b']) h;
insert into storage.objects (bucket_id, name, owner_id) select 'media-uploads', 'admin/' || tests.u('admin') || '/' || repeat('c', 32) || s || '.jpg', tests.u('admin') from unnest(array['', '-t']) s;

create function tests.payload(h text, extra jsonb default '{}') returns jsonb language sql stable as $$
  select jsonb_build_object('kind', 'VIDEO', 'publisher', 'PLATFORM', 'title', 'Official Opening Film', 'category', 'PROMO', 'consent', 'ADULTS', 'rights', true,
    'competition_id', '60000000-0000-4000-8000-000000000001', 'team_ids', jsonb_build_array(tests.home()),
    'video_file', jsonb_build_object('path', tests.vpath(h), 'duration', 42.5, 'width', 1920, 'height', 1080),
    'photos', jsonb_build_array(jsonb_build_object('path', 'admin/' || tests.u('admin') || '/' || repeat('c', 32) || '.jpg',
      'thumb', 'admin/' || tests.u('admin') || '/' || repeat('c', 32) || '-t.jpg', 'width', 1920, 'height', 1080))) || extra $$;
create function tests.pics(i uuid) returns jsonb language sql stable as $$
  select jsonb_build_array(jsonb_build_object('path', 'items/' || i || '/' || repeat('c', 32) || '.jpg', 'thumb', 'items/' || i || '/' || repeat('c', 32) || '-t.jpg', 'width', 1920, 'height', 1080)) $$;
create function tests.pub(i uuid, h text) returns text language sql stable as $$ select 'items/' || i || '/' || repeat(h, 32) || '.mp4' $$;
grant execute on all functions in schema tests to anon, authenticated;

-- Buckets
select is((select public from storage.buckets where id = 'media-videos'), false, 'uploaded videos are private until published');
select is((select file_size_limit from storage.buckets where id = 'media-videos'), 52428800::bigint, 'videos are capped at 50 MB');

-- ── Representatives ──────────────────────────────────────────────────────────
select tests.login(tests.u('rep'));
select throws_ok(format('select public.media_save(%L)', jsonb_build_object('kind', 'VIDEO', 'publisher', 'PLATFORM', 'team_id', tests.home(), 'title', 'Fake')), 'EK403', null, 'a representative cannot post as EKSU Sports Hub');
select throws_ok(format('select public.media_save(%L)', jsonb_build_object('kind', 'VIDEO', 'title', 'Fake')), 'EK403', null, 'nor leave the team out');
select throws_ok(format('select public.media_save(%L)', jsonb_build_object('kind', 'VIDEO', 'team_id', tests.home(), 'video_file', '{"path":"x"}'::jsonb)), 'EK403', null, 'nor attach an uploaded video');
select lives_ok(format('insert into tests.item values (''rep'', public.media_save(%L))', jsonb_build_object('kind', 'VIDEO', 'team_id', tests.home(), 'title', 'Team video', 'video_id', 'dQw4w9WgXcQ', 'consent', 'ADULTS', 'rights', true, 'submit', true)), 'a representative can still submit a YouTube video');
select is(public.media_get(tests.item('rep'))->>'publisher', 'TEAM', 'it belongs to the team');
select is(public.media_get(tests.item('rep'))->>'status', 'SUBMITTED', 'and waits for an editor');
select throws_ok(format('select public.admin_media_post(%L, ''x-y-z'', ''[]'', null, false)', jsonb_build_object('id', tests.item('rep'))), 'EK403', null, 'a representative cannot publish with the official action');
select throws_ok(format('select public.admin_media_publish(%L, ''x-y-z'', ''[]'', false)', tests.item('rep')), 'EK403', null, 'nor with the editorial one');
select is(private.media_can_upload_video('admin/' || tests.u('rep') || '/' || repeat('a', 32) || '.mp4'), false, 'a representative cannot upload video files');
select throws_ok(format('insert into storage.objects (bucket_id, name, owner_id) values (''media-videos'', %L, %L)', 'admin/' || tests.u('rep') || '/' || repeat('a', 32) || '.mp4', tests.u('rep')), '42501', null, 'storage refuses it too');
select is((select count(*)::int from storage.objects where bucket_id = 'media-videos'), 0, 'and cannot see uploaded videos');
reset role;
select tests.login(tests.u('op'));
select throws_ok(format('select public.media_save(%L)', tests.payload('a')), 'EK403', null, 'an operator cannot post');
select is(private.media_can_upload_video('admin/' || tests.u('op') || '/' || repeat('a', 32) || '.mp4'), false, 'or upload');
reset role;

-- ── Administrator ────────────────────────────────────────────────────────────
select tests.login(tests.u('admin'));
select is(private.media_can_upload_video('admin/' || tests.u('admin') || '/' || repeat('d', 32) || '.mp4'), true, 'an administrator can upload to their folder');
select is(private.media_can_upload_video('admin/' || tests.u('rep') || '/' || repeat('d', 32) || '.mp4'), false, 'not to someone else''s');
select is(private.media_can_upload_video('admin/' || tests.u('admin') || '/' || repeat('d', 32) || '.exe'), false, 'and only MP4 files');
select throws_ok(format('select public.media_save(%L)', tests.payload('a', '{"publisher":"TEAM"}')), 'EK422', null, 'posting as a team needs the team');
select throws_ok(format('select public.media_save(%L)', tests.payload('a', '{"video_id":"dQw4w9WgXcQ"}')), 'EK422', null, 'a post has one video, not two');
select throws_ok(format('select public.media_save(%L)', tests.payload('e')), 'EK422', null, 'the file must have been uploaded');
select throws_ok(format('select public.media_save(%L)', tests.payload('a', jsonb_build_object('video_file', tests.payload('a')->'video_file' || '{"duration": 400}'))), 'EK422', null, 'long videos go to YouTube');
select lives_ok(format('insert into tests.item values (''film'', public.media_save(%L))', tests.payload('a')), 'saves an official draft');
select is(public.media_get(tests.item('film'))->>'publisher', 'PLATFORM', 'published by the platform');
select is(public.media_get(tests.item('film'))->>'team_id', null, 'with no team as publisher');
select is(public.admin_media_list('OFFICIAL_VIDEOS', 10, 0)->'items'->0->>'id', tests.item('film')::text, 'listed under official videos');
reset role;
select tests.login_anon();
select is((select count(*)::int from public.media_items where id = tests.item('film')), 0, 'a draft is not public');
reset role;

select tests.login(tests.u('admin'));
select throws_ok(format('select public.admin_media_post(%L, ''film-1'', %L, %L, true)', tests.payload('a', jsonb_build_object('id', tests.item('film'))), tests.pics(tests.item('film')), 'items/other.mp4'), 'EK422', null, 'the public copy must match the upload');
select throws_ok(format('select public.admin_media_post(%L, ''film-1'', ''[]'', %L, true)', tests.payload('a', jsonb_build_object('id', tests.item('film'))), tests.pub(tests.item('film'), 'a')), 'EK422', null, 'an uploaded video needs a cover');
select is(public.media_get(tests.item('film'))->>'status', 'DRAFT', 'a failed publish changes nothing');
select lives_ok(format('select public.admin_media_post(%L, ''film-1'', %L, %L, true)', tests.payload('a', jsonb_build_object('id', tests.item('film'))), tests.pics(tests.item('film')), tests.pub(tests.item('film'), 'a')), 'publishes in one step');
reset role;
select tests.login_anon();
select results_eq(format('select publisher, slug, public_video->>''path'', (public_video->>''duration'')::numeric, competition_id::text, team_ids::text[] from public.media_items where id = %L', tests.item('film')),
  format('select ''PLATFORM'', ''film-1'', %L, 42.5, ''60000000-0000-4000-8000-000000000001'', array[%L]', tests.pub(tests.item('film'), 'a'), tests.home()), 'the public sees publisher, video, competition and tagged team');
select throws_ok('select video_file from public.media_items', '42501', null, 'the private path is hidden');
reset role;

-- Replace the video of a live post: the date and address stay, old files are returned for deletion.
update public.media_items set published_at = '2026-12-01 10:00+00' where id = tests.item('film');
select tests.login(tests.u('admin'));
select throws_ok(format('select public.media_save(%L)', tests.payload('b', jsonb_build_object('id', tests.item('film')))), 'EK409', null, 'a live video file cannot be swapped without its public copy');
create temp table r on commit drop as select public.admin_media_post(tests.payload('b', jsonb_build_object('id', tests.item('film'), 'title', 'New cut')), 'ignored', tests.pics(tests.item('film')), tests.pub(tests.item('film'), 'b'), false) as j;
select is((select j->>'slug' from r), 'film-1', 'keeps its address');
select is((select j->>'public_video' from r), tests.pub(tests.item('film'), 'a'), 'returns the old public copy');
select is((select j->'videos' from r), jsonb_build_array(tests.vpath('a')), 'and the old upload');
select is((select j->'public' from r), '[]'::jsonb, 'the unchanged cover is kept');
select is((public.media_get(tests.item('film'))->>'published_at')::timestamptz, '2026-12-01 10:00+00'::timestamptz, 'keeps its date');

-- Unpublish, then delete.
select is(public.admin_media_review(tests.item('film'), 'UNPUBLISH', null)->>'public_video', tests.pub(tests.item('film'), 'b'), 'unpublishing returns the public copy to delete');
reset role;
select tests.login_anon();
select is((select count(*)::int from public.media_items where id = tests.item('film')), 0, 'an unpublished post is not public');
reset role;
select tests.login(tests.u('admin'));
select is(public.media_delete(tests.item('film'))->'videos', jsonb_build_array(tests.vpath('b')), 'deleting returns the upload');

-- Editorial route for team posts is unchanged.
select lives_ok(format('select public.admin_media_publish(p_id => %L, p_slug => ''team-video'', p_public_photos => ''[]'', p_featured => false)', tests.item('rep')), 'an administrator publishes a team video as before');
select is(public.media_get(tests.item('rep'))->>'publisher', 'TEAM', 'credited to the team');
select throws_ok(format('insert into tests.item values (''dup'', public.media_save(%L)); select public.admin_media_publish(tests.item(''dup''), ''dup-video'', ''[]'', false)', jsonb_build_object('kind', 'VIDEO', 'publisher', 'PLATFORM', 'title', 'Dup', 'video_id', 'dQw4w9WgXcQ')), 'EK409', null, 'the same YouTube video is not published twice');
reset role;
select * from finish();
rollback;
