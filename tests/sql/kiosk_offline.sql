-- The tablet's offline punches (migration 007). Runs after review.sql (uses its worker Paco).

set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000e1');
select test.expect((public.kiosk_offline_punch('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000009a1',
  'clock_out', now() - interval '1 hour', 'Tablet sin conexión') ->> 'ok')::boolean, 'the tablet sends a punch it kept offline');
reset role;
select test.expect((select action = 'propose' and kind = 'add' and punch_type = 'clock_out'
                           and by_worker = '20000000-0000-0000-0000-0000000009a1' and worker_id = by_worker
                    from public.correction_actions where correction_id = '40000000-0000-0000-0000-000000000001'),
  'it becomes the worker''s own proposal to add the punch');
select test.expect(public.correction_status('40000000-0000-0000-0000-000000000001') = 'pending', 'a manager still has to accept it');
select test.expect((select count(*) = 0 from public.punches where worker_id = '20000000-0000-0000-0000-0000000009a1' and type = 'clock_out'),
  'nothing reaches the punches ledger directly');
select test.expect((select count(*) = 1 from public.access_log where action = 'kiosk_offline_punch'), 'the tablet''s offline punch is logged');
set role authenticated;

select test.as_user('00000000-0000-0000-0000-0000000000e1');
select test.expect((public.kiosk_offline_punch('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000009a1',
  'clock_out', now() - interval '1 hour', 'Tablet sin conexión') ->> 'duplicate')::boolean, 'sending the same item twice stores it once');
select test.expect_error($$select public.kiosk_offline_punch('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-0000000009a1',
  'clock_in', now() - interval '8 days', 'x')$$, 'out of range', 'a tablet time over a week old is refused');
select test.expect_error($$select public.kiosk_offline_punch('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-0000000009a1',
  'clock_in', now() - interval '1 hour', '')$$, 'reason', 'an offline punch needs a reason');
select test.expect((public.kiosk_offline_punch('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-0000000009a2',
  'clock_in', now() - interval '1 hour', 'x') ->> 'reason') = 'unknown_worker', 'the tablet cannot send punches for another company');
select test.expect_error($$insert into public.correction_actions (correction_id, action, kind, worker_id, punch_type, at, by_worker, note)
  values ('40000000-0000-0000-0000-000000000005', 'propose', 'add', '20000000-0000-0000-0000-0000000009a1', 'clock_in',
          now() - interval '1 hour', '20000000-0000-0000-0000-0000000009a1', 'x')$$,
  'not allowed|row-level security', 'the tablet cannot write corrections directly');

select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect_error($$select public.kiosk_offline_punch('40000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-0000000000b1',
  'clock_in', now() - interval '1 hour', 'x')$$, 'only the bar tablet', 'only the tablet sends offline punches');

select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
insert into public.correction_actions (correction_id, action, worker_id, by_worker)
  values ('40000000-0000-0000-0000-000000000001', 'accept', '20000000-0000-0000-0000-0000000009a1', '20000000-0000-0000-0000-0000000000a1');
reset role;
select test.expect(public.correction_status('40000000-0000-0000-0000-000000000001') = 'applied', 'the manager accepts it');
\echo kiosk_offline.sql passed
