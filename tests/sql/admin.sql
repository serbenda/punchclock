-- Administration panel rules. Runs after rules.sql, reusing its fixture
-- (Ana manager with two-factor on, Luis, Marta, the inspector and the tablet).

set role authenticated;

-- ---------------------------------------------------------------- only managers
select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect_error($$select * from public.admin_staff()$$, 'only a manager', 'workers cannot open the admin panel');
select test.expect_error($$select public.admin_save_worker(null, 'Intruso', 'manager', 'full', 40)$$, 'only a manager', 'workers cannot add staff');
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal1');
select test.expect_error($$select * from public.admin_staff()$$, 'only a manager', 'a manager with 2FA must pass it to administer');

select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select count(*) = 5 from public.admin_staff()), 'the manager sees the whole staff with account status');
select test.expect((select has_pin from public.admin_staff() where name = 'Marta'), 'the panel shows who has a PIN');

-- ---------------------------------------------------------------- staff records
select test.expect_error($$select public.admin_save_worker(null, 'Pepe', 'worker', null, null)$$, 'contract type', 'staff need a contract and hours');
create temporary table pepe as select public.admin_save_worker(null, 'Pepe', 'worker', 'part', 20) as id;
select test.expect((select role = 'worker' and weekly_hours = 20 from public.admin_staff() where name = 'Pepe'), 'a manager adds a person');
select public.admin_save_worker((select id from pepe), 'Pepe', 'worker', 'full', 40);
select test.expect((select weekly_hours = 40 from public.admin_staff() where name = 'Pepe'), 'a manager edits the contract');
select test.expect((select detail -> 'before' ->> 'schedule' = 'part' and detail -> 'after' ->> 'schedule' = 'full'
                    from public.access_log where action = 'worker_updated' order by id desc limit 1), 'the change is logged with before and after');
select test.expect_error($$select public.admin_save_worker('20000000-0000-0000-0000-0000000000a1', 'Ana', 'worker', 'full', 40)$$,
  'own manager role', 'a manager cannot demote themselves');
select test.expect_error($$select public.admin_set_active('20000000-0000-0000-0000-0000000000a1', false)$$, 'deactivate yourself', 'a manager cannot deactivate themselves');

-- ---------------------------------------------------------------- deactivation
select public.admin_set_active('20000000-0000-0000-0000-0000000000b1', false);
select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect((select count(*) = 0 from public.punches), 'a deactivated person sees nothing');
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select count(*) > 0 from public.punches where worker_id = '20000000-0000-0000-0000-0000000000b1'), 'their records are kept');
select public.admin_set_active('20000000-0000-0000-0000-0000000000b1', true);

-- ---------------------------------------------------------------- PIN lock and unlock
select test.as_user('00000000-0000-0000-0000-0000000000e1');
select public.kiosk_verify('20000000-0000-0000-0000-0000000000c1', '0000') from generate_series(1, 5);
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000000c1', '4321') ->> 'reason') = 'locked', 'five wrong PINs lock it');
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select pin_locked from public.admin_staff() where name = 'Marta'), 'the panel shows the lock');
select public.admin_unlock_pin('20000000-0000-0000-0000-0000000000c1');
select test.as_user('00000000-0000-0000-0000-0000000000e1');
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000000c1', '4321') ->> 'ok')::boolean, 'after unlocking, the right PIN works again');

select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select public.admin_clear_pin('20000000-0000-0000-0000-0000000000c1');
select test.expect((select not has_pin from public.admin_staff() where name = 'Marta'), 'a manager clears a forgotten PIN');

-- ---------------------------------------------------------------- company
select public.admin_update_company('Álvaro''s Gastrobar', true);
select test.expect((select name = 'Álvaro''s Gastrobar' from public.companies), 'a manager renames the company');
select test.expect((select detail -> 'after' ->> 'require_presence' = 'true' from public.access_log where action = 'company_updated'),
  'presence required is switched on and logged');

-- ---------------------------------------------------------------- other companies
reset role;
insert into public.companies (id, name) values ('10000000-0000-0000-0000-000000000002', 'Otro bar');
insert into public.workers (id, company_id, name, role, schedule, weekly_hours)
  values ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-000000000002', 'Ajeno', 'worker', 'full', 40);
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select count(*) = 0 from public.admin_staff() where name = 'Ajeno'), 'a manager does not see other companies');
select test.expect_error($$select public.admin_save_worker('20000000-0000-0000-0000-0000000000f1', 'Ajeno', 'worker', 'full', 40)$$,
  'unknown worker', 'a manager cannot edit other companies');
select test.expect_error($$select public.admin_clear_pin('20000000-0000-0000-0000-0000000000f1')$$, 'unknown worker', 'nor clear their PINs');

-- ---------------------------------------------------------------- the server function's role
reset role;
set role service_role;
select test.expect_error($$delete from public.punches$$, 'permission denied|append-only', 'even the server role cannot delete punches');
reset role;
\echo ALL DATABASE TESTS PASSED
