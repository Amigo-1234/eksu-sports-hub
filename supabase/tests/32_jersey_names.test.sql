-- Jersey names: column limits, admin-only setter, public lookup only for public players.
begin;
select plan(5);

select has_column('public', 'players', 'jersey_name', 'players.jersey_name exists');
select throws_ok($$ insert into public.players (display_name, jersey_name) values ('Too Long', repeat('x', 21)) $$, '23514', null, 'jersey name over 20 characters is refused');
select lives_ok($$ insert into public.players (display_name, jersey_name) values ('Okay Name', 'OKAY') $$, 'a short jersey name is accepted');

set local role anon;
select throws_ok($$ select public.admin_set_player_jersey_name(gen_random_uuid(), 'X') $$, '42501', null, 'anonymous visitors cannot set jersey names');
select lives_ok($$ select * from public.public_jersey_names(array[gen_random_uuid()]) $$, 'anyone can read the public jersey lookup');
reset role;

select * from finish();
rollback;
