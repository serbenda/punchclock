-- Database rules test. Run after supabase_stub.sql and all migrations.
-- Any failed expectation raises and stops the run (psql -v ON_ERROR_STOP=1).

create schema test;
create function test.expect(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if;
  raise notice 'ok - %', what;
end $$;
create function test.expect_error(stmt text, pattern text, what text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAILED (no error): %', what;
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
  if sqlerrm !~* pattern then raise exception 'FAILED (wrong error "%"): %', sqlerrm, what; end if;
  raise notice 'ok - %', what;
end $$;
create function test.as_user(u text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.uid', u, false), set_config('request.jwt', json_build_object('aal', aal)::text, false)
$$;
grant usage on schema test to authenticated, service_role;
grant execute on all functions in schema test to authenticated, service_role;

-- Fixture: one bar, a manager, two workers, an inspector and the tablet.
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000e1');
insert into public.companies (id, name) values ('10000000-0000-0000-0000-000000000001', 'Bar');
insert into public.workers (id, company_id, auth_user_id, name, role, schedule, weekly_hours) values
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Ana', 'manager', 'full', 40),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'Luis', 'worker', 'full', 40),
  ('20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Marta', 'worker', 'part', 20);
insert into public.workers (id, company_id, auth_user_id, name, role) values
  ('20000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'Inspección', 'inspector'),
  ('20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000e1', 'Tablet', 'kiosk');

set role authenticated;

-- ---------------------------------------------------------------- punches
select test.as_user('00000000-0000-0000-0000-0000000000b1');
insert into public.punches (worker_id, type, at) values ('20000000-0000-0000-0000-0000000000b1', 'clock_in', '2000-01-01');
select test.expect((select at > now() - interval '1 minute' from public.punches where seq = 1), 'the server sets the time, not the device');
select test.expect((select via = 'app' from public.punches where seq = 1), 'an app punch is marked as app');
select test.expect_error($$insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000000b1', 'clock_in')$$,
  'not allowed after', 'two clock-ins in a row are refused');
select test.expect_error($$insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000000c1', 'clock_in')$$,
  'only clock in for yourself|row-level security', 'nobody clocks in for someone else');
select test.expect_error($$update public.punches set type = 'clock_out'$$, 'permission denied|append-only', 'punches cannot be updated');
select test.expect_error($$delete from public.punches$$, 'permission denied|append-only', 'punches cannot be deleted');

-- ---------------------------------------------------------------- PIN and tablet
select test.as_user('00000000-0000-0000-0000-0000000000c1');
select test.expect_error($$select public.set_my_pin('12')$$, '4 to 6 digits', 'short PINs are refused');
select public.set_my_pin('4321');
select test.expect(public.has_pin(), 'a worker sets their own PIN');
select test.expect_error($$select * from public.worker_pins$$, 'permission denied', 'PIN hashes are not readable');
select test.expect_error($$select public.kiosk_punch('20000000-0000-0000-0000-0000000000c1', '4321', 'clock_in')$$,
  'only the bar tablet', 'only the tablet can use PIN clock-in');

select test.as_user('00000000-0000-0000-0000-0000000000e1');
select test.expect((select count(*) filter (where role in ('worker', 'manager')) = 3 from public.workers), 'the tablet sees the staff names');
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000000c1', '0000') ->> 'reason') = 'wrong_pin', 'a wrong PIN is rejected');
select test.expect((public.kiosk_punch('20000000-0000-0000-0000-0000000000c1', '4321', 'clock_in') ->> 'ok')::boolean, 'Marta clocks in on the tablet with her PIN');
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000000c1', '4321') ->> 'state') = 'working', 'the tablet shows her current state');
select test.expect_error($$insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000000e1', 'clock_in')$$,
  'only clock in for yourself', 'the tablet account cannot clock in as itself');
select public.kiosk_verify('20000000-0000-0000-0000-0000000000b1', '9999') from generate_series(1, 5);
select test.expect((public.kiosk_verify('20000000-0000-0000-0000-0000000000b1', '9999') ->> 'reason') = 'locked', 'five wrong PINs lock the worker for 15 minutes');

-- ---------------------------------------------------------------- QR code
select test.expect((public.kiosk_qr() ->> 'code') ~ '^[0-9a-f]{10}$', 'the tablet gets a rotating code');
create temporary table qr as select public.kiosk_qr() ->> 'code' as code;
select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect((public.punch_with_code('break_start', 'deadbeef00') ->> 'reason') = 'expired_code', 'a wrong code is refused');
select test.expect((public.punch_with_code('break_start', (select code from qr)) ->> 'ok')::boolean, 'Luis punches from his phone with the QR code');
select test.expect((select via = 'qr' from public.punches where type = 'break_start'), 'the QR punch is marked as qr');

-- ---------------------------------------------------------------- presence required
reset role;
update public.companies set require_presence = true;
set role authenticated;
select test.expect_error($$insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000000b1', 'break_end')$$,
  'presence required', 'with presence required, a phone alone cannot clock in');
reset role;
update public.companies set require_presence = false;
set role authenticated;

-- ---------------------------------------------------------------- corrections
select test.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.correction_actions (correction_id, action, kind, worker_id, target_punch_id, at, by_worker, note)
  select '30000000-0000-0000-0000-000000000001', 'propose', 'amend', worker_id, id, now() - interval '1 hour',
         '20000000-0000-0000-0000-0000000000a1', 'Entró antes'
  from public.punches where worker_id = '20000000-0000-0000-0000-0000000000c1';
select test.expect_error($$insert into public.correction_actions (correction_id, action, worker_id, by_worker)
  values ('30000000-0000-0000-0000-000000000001', 'accept', '20000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000a1')$$,
  'other party', 'nobody answers their own proposal');
select test.as_user('00000000-0000-0000-0000-0000000000c1');
select test.expect_error($$insert into public.correction_actions (correction_id, action, worker_id, by_worker)
  values ('30000000-0000-0000-0000-000000000001', 'reject', '20000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1')$$,
  'needs a reason', 'a rejection needs a reason');
insert into public.correction_actions (correction_id, action, worker_id, by_worker, note)
  values ('30000000-0000-0000-0000-000000000001', 'reject', '20000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1', 'No es así');
select test.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.correction_actions (correction_id, action, worker_id, by_worker)
  values ('30000000-0000-0000-0000-000000000001', 'enforce', '20000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000a1');
reset role;
select test.expect(public.correction_status('30000000-0000-0000-0000-000000000001') = 'applied', 'a manager can apply a disputed correction');
set role authenticated;

-- ---------------------------------------------------------------- absences and receipts
select test.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.absences (worker_id, kind, from_date, to_date, by_worker)
  values ('20000000-0000-0000-0000-0000000000b1', 'vacation', current_date + 10, current_date + 14, '20000000-0000-0000-0000-0000000000a1');
insert into public.absences (worker_id, kind, from_date, to_date, by_worker, cancels)
  select worker_id, kind, from_date, to_date, by_worker, id from public.absences;
select test.expect((select count(*) = 2 from public.absences), 'an absence is cancelled by a new row, not deleted');
select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect_error($$insert into public.absences (worker_id, kind, from_date, to_date, by_worker)
  values ('20000000-0000-0000-0000-0000000000b1', 'vacation', current_date, current_date, '20000000-0000-0000-0000-0000000000b1')$$,
  'only a manager|row-level security', 'workers cannot record absences');
insert into public.summary_receipts (worker_id, month, summary_hash) values ('20000000-0000-0000-0000-0000000000b1', '2026-10', 'abc');
select test.expect((select count(*) = 1 from public.summary_receipts), 'a worker acknowledges their monthly summary');
select test.expect_error($$insert into public.summary_receipts (worker_id, month, summary_hash) values ('20000000-0000-0000-0000-0000000000c1', '2026-10', 'abc')$$,
  'own summary|row-level security', 'nobody acknowledges for someone else');

-- ---------------------------------------------------------------- inspectorate
select test.as_user('00000000-0000-0000-0000-0000000000d1');
select test.expect((select count(*) = 0 from public.punches), 'without granted access the inspector sees nothing');
select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect_error($$select public.set_inspector_access('20000000-0000-0000-0000-0000000000d1', 7)$$, 'only a manager', 'workers cannot grant inspector access');
select test.as_user('00000000-0000-0000-0000-0000000000a1');
select public.set_inspector_access('20000000-0000-0000-0000-0000000000d1', 7);
select test.as_user('00000000-0000-0000-0000-0000000000d1');
select test.expect((select count(*) > 0 from public.punches), 'with granted access the inspector sees the punches');
select test.expect((select bool_and(ok) from public.verify_chains()), 'both hash chains verify');
select test.expect((select count(*) >= 2 from public.access_log where action in ('inspector_access_granted', 'verify')), 'access grants and checks are logged');
select test.expect_error($$insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000000d1', 'clock_in')$$,
  'only clock in for yourself', 'the inspector cannot clock in');

-- ---------------------------------------------------------------- two-factor for managers
reset role;
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-0000000000a1', 'verified');
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal1');
select test.expect((select count(*) = 0 from public.punches), 'a manager with 2FA enrolled sees nothing without passing it');
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select count(*) > 0 from public.punches), 'after passing 2FA the manager sees everything');

-- ---------------------------------------------------------------- tampering
reset role;
alter table public.punches disable trigger punches_append_only;
update public.punches set at = at - interval '1 hour' where seq = 1;
alter table public.punches enable trigger punches_append_only;
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select broken_at = 1 from public.verify_chains() where ledger = 'punches'), 'a change made directly in the database is detected');

select test.as_user('', 'aal1');
select test.expect((select count(*) = 0 from public.punches), 'signed-out visitors see nothing');
reset role;
\echo rules.sql passed
