-- Fixes from the pre-pilot review (migration 006). Runs after the other files.

reset role;
update public.companies set require_presence = false; -- admin.sql switched it on; these tests punch from the app
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000009a1'), ('00000000-0000-0000-0000-0000000009a2');
insert into public.companies (id, name) values ('10000000-0000-0000-0000-000000000009', 'Bar de Gema');
insert into public.workers (id, company_id, auth_user_id, name, role, schedule, weekly_hours) values
  ('20000000-0000-0000-0000-0000000009a1', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000009a1', 'Paco', 'worker', 'full', 40),
  ('20000000-0000-0000-0000-0000000009a2', '10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000009a2', 'Gema', 'manager', 'full', 40);
set role authenticated;

-- ---------------------------------------------------------------- a correction id is proposed once
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
insert into public.correction_actions (correction_id, action, kind, worker_id, at, by_worker, note)
  values ('30000000-0000-0000-0000-0000000009c1', 'propose', 'add', '20000000-0000-0000-0000-0000000009a1',
          now() - interval '2 hours', '20000000-0000-0000-0000-0000000000a1', 'Olvidó fichar');
select test.as_user('00000000-0000-0000-0000-0000000009a1');
select test.expect_error($$insert into public.correction_actions (correction_id, action, kind, worker_id, at, by_worker, note)
  values ('30000000-0000-0000-0000-0000000009c1', 'propose', 'add', '20000000-0000-0000-0000-0000000009a1',
          now() - interval '9 hours', '20000000-0000-0000-0000-0000000009a1', 'Mía')$$,
  'already exists', 'a worker cannot re-propose the manager''s correction and accept it himself');
insert into public.correction_actions (correction_id, action, kind, worker_id, at, by_worker, note)
  values ('30000000-0000-0000-0000-0000000009c2', 'propose', 'add', '20000000-0000-0000-0000-0000000009a1',
          now() - interval '3 hours', '20000000-0000-0000-0000-0000000009a1', 'Entré antes');
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect_error($$insert into public.correction_actions (correction_id, action, kind, worker_id, at, by_worker, note)
  values ('30000000-0000-0000-0000-0000000009c2', 'propose', 'add', '20000000-0000-0000-0000-0000000009a1',
          now() - interval '1 hour', '20000000-0000-0000-0000-0000000000a1', 'Otra')$$,
  'already exists', 'a manager cannot take over a worker''s proposal');

-- ---------------------------------------------------------------- corrections stay within the company
select test.as_user('00000000-0000-0000-0000-0000000009a2');
select test.expect_error($$insert into public.correction_actions (correction_id, action, kind, worker_id, at, by_worker, note)
  values ('30000000-0000-0000-0000-0000000009c3', 'propose', 'add', '20000000-0000-0000-0000-0000000009a1',
          now() - interval '1 hour', '20000000-0000-0000-0000-0000000009a2', 'x')$$,
  'own records', 'a manager cannot propose for another company''s worker');
select test.expect_error($$insert into public.correction_actions (correction_id, action, worker_id, by_worker)
  values ('30000000-0000-0000-0000-0000000009c2', 'accept', '20000000-0000-0000-0000-0000000009a1', '20000000-0000-0000-0000-0000000009a2')$$,
  'unknown correction', 'a manager cannot answer another company''s correction');
reset role;
select test.expect(public.correction_status('30000000-0000-0000-0000-0000000009c2') = 'pending', 'the worker''s proposal is still pending');
set role authenticated;

-- ---------------------------------------------------------------- a forgotten clock-out doesn't block the next shift
select test.as_user('00000000-0000-0000-0000-0000000009a1');
insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000009a1', 'clock_in');
reset role;
alter table public.punches disable trigger punches_append_only;
update public.punches set at = at - interval '20 hours' where worker_id = '20000000-0000-0000-0000-0000000009a1';
alter table public.punches enable trigger punches_append_only;
select test.expect(public.worker_state('20000000-0000-0000-0000-0000000009a1') ->> 'state' = 'out', 'a shift open for 20 hours counts as out');
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000009a1');
insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000009a1', 'clock_in');
select test.expect((select count(*) = 2 from public.punches where worker_id = '20000000-0000-0000-0000-0000000009a1' and type = 'clock_in'),
  'after a forgotten clock-out the worker can clock in again');
select test.expect_error($$insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000009a1', 'clock_in')$$,
  'not allowed after', 'a fresh open shift still refuses a second clock-in');
reset role;
select test.expect(public.worker_state('20000000-0000-0000-0000-0000000009a1') ->> 'state' = 'working', 'the new shift is open');
set role authenticated;

-- ---------------------------------------------------------------- PIN of 6 digits and the slow brute force
select test.as_user('00000000-0000-0000-0000-0000000009a1');
select public.set_my_pin('123456');
select test.as_user('00000000-0000-0000-0000-0000000000e1');
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000009a1', '123456') ->> 'ok')::boolean, 'a 6-digit PIN works on the tablet');
reset role;
update public.pin_attempts set at = now() - interval '4 hours' where worker_id = '20000000-0000-0000-0000-0000000009a1';
insert into public.pin_attempts (worker_id, kiosk_worker_id, ok, at)
  select '20000000-0000-0000-0000-0000000009a1', '20000000-0000-0000-0000-0000000000e1', false, now() - interval '3 hours'
  from generate_series(1, 9);
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000e1');
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000009a1', '000000') ->> 'reason') = 'wrong_pin', 'the tenth failure is still just a wrong PIN');
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000009a1', '123456') ->> 'reason') = 'locked',
  'ten failures since the last success lock the PIN, even spread over hours');
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select public.admin_unlock_pin('20000000-0000-0000-0000-0000000009a1');
select test.as_user('00000000-0000-0000-0000-0000000000e1');
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000009a1', '123456') ->> 'ok')::boolean, 'a manager unlocks it');
reset role;
\echo review.sql passed
