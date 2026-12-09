-- Admin dashboard checks: admin only; stale fixtures, unnamed scorers, readiness.
begin;
\ir helpers.inc
select no_plan();
create temp table u as select tests.make_user('dash31@test.local', array['ADMIN']) as admin, tests.make_user('dash31-op@test.local', array['OPERATOR']) as op;
grant select on u to anon, authenticated;
update public.matches set status = 'SCHEDULED', scheduled_at = now() - interval '1 day' where id = tests.m1();
update public.matches set status = 'SCHEDULED', scheduled_at = now() + interval '2 days' where id = tests.m2();

select tests.login((select op from u));
select throws_ok($$ select public.admin_dashboard_checks() $$, 'EK403', null, 'operators cannot read admin checks');
select tests.login((select admin from u));
select ok((select bool_or(x ->> 'id' = tests.m1()::text) from jsonb_array_elements(public.admin_dashboard_checks() -> 'stale') x), 'past fixture without result flagged');
select ok((select bool_or(x ->> 'id' = tests.m2()::text) from jsonb_array_elements(public.admin_dashboard_checks() -> 'readiness') x), 'next-7-days match in readiness');
select is((select jsonb_typeof(x -> 'home_lineup') from jsonb_array_elements(public.admin_dashboard_checks() -> 'readiness') x where x ->> 'id' = tests.m2()::text), 'boolean', 'line-up readiness reported');
reset role;
select * from finish();
rollback;
