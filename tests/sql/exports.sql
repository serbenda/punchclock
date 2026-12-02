-- The P05 exports are logged (migration 008). Runs after admin.sql, reusing its fixture (Ana, manager).

set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select public.log_access('export_payroll', '{"month": "2026-11"}');
select public.log_access('print_all_summaries', '{"month": "2026-11"}');
select public.log_access('export_own_punches', '{"month": "2026-11"}');
select test.expect_error($$select public.log_access('drop_everything')$$, 'unknown action', 'an unknown action is refused');
reset role;
select test.expect((select count(*) = 3 from public.access_log
                    where action in ('export_payroll', 'print_all_summaries', 'export_own_punches')),
  'the three new exports are in the access log');
\echo exports.sql passed
