-- Workers' representatives (draft royal decree, arts. 4.b and 6.2).
-- Runs after admin.sql, reusing the same fixture.

-- ---------------------------------------------------------------- set-up
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000f2');
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
create temporary table rep as select public.admin_save_worker(null, 'Comité', 'representative', 'full', 40) as id;
select test.expect((select role = 'representative' and schedule is null and weekly_hours is null
                    from public.admin_staff() where name = 'Comité'), 'a manager adds a representative, with no contract in the app');
reset role;
update public.workers set auth_user_id = '00000000-0000-0000-0000-0000000000f2' where id = (select id from rep);
set role authenticated;

-- ---------------------------------------------------------------- what they see
select test.as_user('00000000-0000-0000-0000-0000000000f2');
select test.expect((public.current_worker()).role = 'representative', 'the representative signs in, with no expiry date');
select test.expect((select count(distinct worker_id) >= 2 from public.punches), 'they see every worker''s punches');
select test.expect((select count(*) > 0 from public.correction_actions), 'they see every correction');
select test.expect((select count(*) filter (where role in ('worker', 'manager')) >= 3 from public.workers), 'they see the staff names');
select test.expect((select count(*) = 0 from public.absences), 'they do not see absences (sick leave is health data)');
select test.expect((select count(*) = 0 from public.summary_receipts), 'nor summary receipts');
select test.expect((select count(*) = 0 from public.access_log), 'nor the access log');
select test.expect((select count(*) = 2 from public.verify_chains()), 'they can run the integrity check');
select public.log_access('export_punches');

-- ---------------------------------------------------------------- what they cannot do
select test.expect_error($$insert into public.punches (worker_id, type) values ((select id from rep), 'clock_in')$$,
  'only clock in for yourself|row-level security|not allowed', 'a representative cannot clock in');
select test.expect_error($$insert into public.correction_actions (correction_id, action, kind, worker_id, at, by_worker, note)
  values (gen_random_uuid(), 'propose', 'add', '20000000-0000-0000-0000-0000000000b1', now() - interval '1 hour', (select id from rep), 'x')$$,
  'row-level security|not allowed|own records', 'nor propose corrections');
select test.expect_error($$select * from public.admin_staff()$$, 'only a manager', 'nor administer');
select test.expect_error($$update public.punches set type = 'clock_out'$$, 'permission denied|append-only', 'nor change punches');

-- ---------------------------------------------------------------- disputes are reported
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
insert into public.correction_actions (correction_id, action, kind, worker_id, target_punch_id, by_worker, note)
  select '30000000-0000-0000-0000-0000000000f2', 'propose', 'void', worker_id, id, '20000000-0000-0000-0000-0000000000a1', 'Fichaje duplicado'
  from public.punches where worker_id = '20000000-0000-0000-0000-0000000000b1' order by seq limit 1;
select test.as_user('00000000-0000-0000-0000-0000000000b1');
insert into public.correction_actions (correction_id, action, worker_id, by_worker, note)
  values ('30000000-0000-0000-0000-0000000000f2', 'reject', '20000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1', 'No está duplicado');
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select (detail ->> 'representatives')::int = 1 from public.access_log
                    where action = 'dispute_to_representatives' and detail ->> 'correction' = '30000000-0000-0000-0000-0000000000f2'),
  'a worker''s disagreement is logged as reported to the representatives');
select test.expect((select count(*) = 1 from public.access_log where action = 'export_punches'
                    and worker_id = (select id from rep)), 'their exports are logged');
select test.as_user('00000000-0000-0000-0000-0000000000f2');
select test.expect((select count(*) = 1 from public.correction_actions
                    where correction_id = '30000000-0000-0000-0000-0000000000f2' and action = 'reject'), 'the representative sees the disagreement');

-- ---------------------------------------------------------------- deactivated representatives
reset role;
update public.workers set active = false where id = (select id from rep);
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000f2');
select test.expect((select count(*) = 0 from public.punches), 'a former representative sees nothing');
reset role;
\echo ALL DATABASE TESTS PASSED
