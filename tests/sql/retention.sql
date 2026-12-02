-- P07 retention (migration 009). Runs last, reusing the rules.sql fixture (Ana manager, Luis, Marta).

-- Fixture: age the records. Punches 1-2 and corrections 1-5 (the two corrections on those punches) 11 years,
-- the rest but the last 2 punches 5 years; then reseal both chains so they verify as they would have been written.
reset role;
alter table public.punches disable trigger punches_append_only;
alter table public.correction_actions disable trigger correction_actions_append_only;
update public.punches set recorded_at = now() - interval '11 years' where seq <= 2;
update public.punches set recorded_at = now() - interval '5 years'
  where seq > 2 and seq <= (select max(seq) - 2 from public.punches);
update public.correction_actions set recorded_at = now() - interval '11 years' where seq <= 5;
update public.correction_actions set recorded_at = now() - interval '5 years' where seq > 5;
do $$
declare
  p public.punches; c public.correction_actions; prev text;
begin
  for p in select * from public.punches where company_id = '10000000-0000-0000-0000-000000000001' order by seq loop
    p.prev_hash := coalesce(prev, repeat('0', 64));
    p.hash := public.punch_hash(p);
    update public.punches set prev_hash = p.prev_hash, hash = p.hash where id = p.id;
    prev := p.hash;
  end loop;
  prev := null;
  for c in select * from public.correction_actions where company_id = '10000000-0000-0000-0000-000000000001' order by seq loop
    c.prev_hash := coalesce(prev, repeat('0', 64));
    c.hash := public.correction_hash(c);
    update public.correction_actions set prev_hash = c.prev_hash, hash = c.hash where id = c.id;
    prev := c.hash;
  end loop;
end $$;
alter table public.punches enable trigger punches_append_only;
alter table public.correction_actions enable trigger correction_actions_append_only;
create temporary table before_purge as
  select (select count(*) from public.punches) as punches, (select count(*) from public.correction_actions) as corrections;
grant select on before_purge to authenticated;

set role authenticated;

-- ---------------------------------------------------------------- who can
select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect_error($$select public.retention_status()$$, 'only a manager', 'a worker cannot see the retention panel');
select test.expect_error($$select public.retention_purge_now()$$, 'only a manager', 'a worker cannot delete records');
select test.expect_error($$select public.retention_purge('10000000-0000-0000-0000-000000000001', now() - interval '4 years')$$,
  'permission denied', 'nobody calls the purge directly');
select test.expect_error($$select public.retention_run()$$, 'permission denied', 'nobody runs the daily job by hand');
select test.expect_error($$delete from public.punches$$, 'permission denied', 'records still cannot be deleted from the app');

select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((public.retention_status() ->> 'mode') = 'ask', 'by default the app asks before deleting');
select test.expect((public.retention_status() ->> 'due')::int > 0, 'the panel counts what is past 4 years');
select test.expect(((public.retention_status() ->> 'forcedAt')::timestamptz) < now(), 'and when the 10-year limit falls');
select test.expect_error($$select public.admin_set_retention('never', false, null)$$, 'unknown retention mode', 'only ask or auto');
select test.expect_error($$select public.admin_set_retention('ask', true, ' ')$$, 'needs a reason', 'a legal hold needs a reason');

-- ---------------------------------------------------------------- legal hold
select public.admin_set_retention('auto', true, 'Inspección 2026/123');
select test.expect_error($$select public.retention_purge_now()$$, 'legal hold', 'a legal hold stops a manual delete');
reset role;
select test.as_user(''); -- the job runs with nobody signed in
select public.retention_run();
select test.expect((select count(*) from public.punches) = (select punches from before_purge), 'and the daily job');
select test.expect((select detail -> 'after' ->> 'note' = 'Inspección 2026/123' from public.access_log
                    where action = 'retention_updated' order by id desc limit 1), 'the change is logged');

-- ---------------------------------------------------------------- 'ask': only the 10-year limit runs alone
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select public.admin_set_retention('ask', false, null);
reset role;
select test.as_user(''); -- the job runs with nobody signed in
select public.retention_run();
select test.expect((select count(*) from public.punches) = (select punches from before_purge) - 2
                   and (select count(*) from public.correction_actions) = (select corrections from before_purge) - 5,
  'asking: the daily job deletes only what is past 10 years');
select test.expect((select through_seq = 2 from public.chain_anchors where ledger = 'punches')
                   and (select through_seq = 5 from public.chain_anchors where ledger = 'corrections'), 'each chain keeps an anchor');

-- ---------------------------------------------------------------- 'auto': the daily job deletes at 4 years
-- Tried in a transaction and rolled back, so the manual delete below finds the same records.
begin;
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select public.admin_set_retention('auto', false, null);
reset role;
select test.as_user(''); -- the job runs with nobody signed in
select public.retention_run();
select test.expect((select count(*) from public.punches) = (select punches from before_purge) - 3
                   and (select count(*) from public.correction_actions) = (select corrections from before_purge) - 7,
  'automatic: the daily job deletes what is past 4 years');
select test.expect((select worker_id is null from public.access_log where action = 'retention_purge' order by id desc limit 1),
  'the job''s delete is logged');
rollback;

-- ---------------------------------------------------------------- the manager deletes the rest
set role authenticated;
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
create temporary table purged as select public.retention_purge_now() as r;
select test.expect((select (r ->> 'punches')::int = 1 and (r ->> 'corrections')::int = 2 from purged),
  'a manager deletes what is past 4 years');
select test.expect((select count(*) = 0 from public.punches where recorded_at < now() - interval '4 years'),
  'no punch past 4 years is left');
select test.expect((select count(*) = 2 from public.correction_actions where correction_id = '40000000-0000-0000-0000-000000000001'),
  'the last correction stays whole, so new steps keep linking');
select test.expect((select count(*) >= 2 from public.punches where recorded_at > now() - interval '1 day'), 'recent punches stay');
select test.expect((select bool_and(ok) from public.verify_chains()), 'both chains still verify from their anchors');
select test.expect((select count(*) = 1 from public.access_log where action = 'retention_purge'
                    and worker_id = '20000000-0000-0000-0000-0000000000a1'), 'the manager''s delete is logged');

-- New records keep linking after a purge.
select test.as_user('00000000-0000-0000-0000-0000000000c1');
insert into public.punches (worker_id, type) values ('20000000-0000-0000-0000-0000000000c1',
  case (select type from public.punches where worker_id = '20000000-0000-0000-0000-0000000000c1' order by at desc, seq desc limit 1)
    when 'clock_in' then 'clock_out' when 'break_end' then 'clock_out' when 'break_start' then 'break_end' else 'clock_in' end);
select test.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
select test.expect((select bool_and(ok) from public.verify_chains()), 'a punch after the purge links to the chain');

select test.expect(not has_function_privilege('anon', 'public.retention_purge_now()', 'execute')
                   and not has_function_privilege('anon', 'public.retention_status()', 'execute'),
  'signed-out callers cannot reach the retention functions');
\echo retention.sql passed
