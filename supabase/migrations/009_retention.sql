-- P07 — Retention.
--
-- Workers' Statute art. 34.9: records are kept for 4 years. GDPR art. 5.1.e: not longer than needed.
-- The owner's decision (2026-12-02): keep 4 years at least; after that each company chooses whether the
-- app asks a manager before deleting ('ask') or deletes on its own ('auto'); nothing is kept past 10 years.
-- A legal hold (open inspection or lawsuit) stops every deletion, the 10-year one included
-- (GDPR art. 17.3.e: data needed for legal claims).
--
-- The punches and corrections ledgers are hash chains. Deleting the oldest rows keeps the chain
-- checkable: chain_anchors stores the seq and hash of the last deleted row, and verify_chains() starts
-- from there. Only a prefix of each chain is deleted, never its last row, so new rows keep linking.

alter table public.companies
  add column retention_mode  text not null default 'ask' check (retention_mode in ('ask', 'auto')),
  add column legal_hold      boolean not null default false,
  add column legal_hold_note text;

create table public.chain_anchors (
  company_id   uuid not null references public.companies (id),
  ledger       text not null check (ledger in ('punches', 'corrections')),
  through_seq  bigint not null,
  hash         text not null,
  purged_at    timestamptz not null default now(),
  primary key (company_id, ledger)
);
alter table public.chain_anchors enable row level security;
revoke all on public.chain_anchors from anon, authenticated;

-- ---------------------------------------------------------------- append-only, except the purge

-- The purge sets punchclock.purging for its own transaction. Clients cannot reach it: they hold no
-- DELETE grant on these tables and no exposed function sets the flag.
create or replace function public.forbid_change()
returns trigger language plpgsql set search_path = public
as $$
begin
  if tg_op = 'DELETE' and current_setting('punchclock.purging', true) = 'on' then
    return old;
  end if;
  raise exception 'punchclock records are append-only: % is not allowed on %', tg_op, tg_table_name;
end;
$$;

-- ---------------------------------------------------------------- the purge

-- Deletes the records of one company older than p_cutoff. Not callable by clients: managers go
-- through retention_purge_now(), the daily job through retention_run().
create or replace function public.retention_purge(p_company uuid, p_cutoff timestamptz)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  c_cut   bigint;
  p_cut   bigint;
  c_max   bigint;
  p_max   bigint;
  last_c  public.correction_actions;
  last_p  public.punches;
  n_c     bigint := 0;
  n_p     bigint := 0;
  n_abs   bigint := 0;
  n_rec   bigint := 0;
  n_log   bigint := 0;
  n_pin   bigint := 0;
  result  jsonb;
begin
  if (select legal_hold from public.companies where id = p_company) then
    raise exception 'legal hold: nothing is deleted while it is on';
  end if;
  if p_cutoff > now() - interval '4 years' then
    raise exception 'records are kept for 4 years';
  end if;

  perform pg_advisory_xact_lock(hashtext('corrections:' || p_company::text));
  perform pg_advisory_xact_lock(hashtext('punches:' || p_company::text));
  perform set_config('punchclock.purging', 'on', true);

  -- Corrections: a prefix of the chain, whole corrections only (a correction with any recent step stays).
  select max(seq) into c_max from public.correction_actions where company_id = p_company;
  select coalesce(min(seq) - 1, c_max - 1) into c_cut from public.correction_actions
    where company_id = p_company
      and correction_id in (select correction_id from public.correction_actions
                            where company_id = p_company and recorded_at >= p_cutoff);
  -- The last row stays, and with it the rest of its correction.
  c_cut := least(c_cut, (select min(seq) - 1 from public.correction_actions
                         where company_id = p_company
                           and correction_id = (select correction_id from public.correction_actions
                                                where company_id = p_company and seq = c_max)));
  if c_cut >= 1 then
    select * into last_c from public.correction_actions where company_id = p_company and seq = c_cut;
    delete from public.correction_actions where company_id = p_company and seq <= c_cut;
    get diagnostics n_c = row_count;
    insert into public.chain_anchors (company_id, ledger, through_seq, hash)
      values (p_company, 'corrections', last_c.seq, last_c.hash)
      on conflict (company_id, ledger) do update set through_seq = excluded.through_seq, hash = excluded.hash, purged_at = now();
  end if;

  -- Punches: a prefix of the chain, stopping before any punch a remaining correction points at.
  select max(seq) into p_max from public.punches where company_id = p_company;
  select coalesce(min(seq) - 1, p_max - 1) into p_cut from public.punches
    where company_id = p_company and recorded_at >= p_cutoff;
  p_cut := least(p_cut, p_max - 1,
                 coalesce((select min(p.seq) - 1 from public.punches p
                           join public.correction_actions c on c.target_punch_id = p.id
                           where p.company_id = p_company), p_max));
  if p_cut >= 1 then
    select * into last_p from public.punches where company_id = p_company and seq = p_cut;
    delete from public.punches where company_id = p_company and seq <= p_cut;
    get diagnostics n_p = row_count;
    insert into public.chain_anchors (company_id, ledger, through_seq, hash)
      values (p_company, 'punches', last_p.seq, last_p.hash)
      on conflict (company_id, ledger) do update set through_seq = excluded.through_seq, hash = excluded.hash, purged_at = now();
  end if;

  -- Absences (a cancellation carries its original's dates, so both go together), receipts, logs.
  delete from public.absences where company_id = p_company and to_date < (p_cutoff at time zone 'Europe/Madrid')::date;
  get diagnostics n_abs = row_count;
  delete from public.summary_receipts where company_id = p_company
    and month < to_char(p_cutoff at time zone 'Europe/Madrid', 'YYYY-MM');
  get diagnostics n_rec = row_count;
  delete from public.access_log where company_id = p_company and at < p_cutoff;
  get diagnostics n_log = row_count;
  delete from public.pin_attempts a using public.workers w
    where a.worker_id = w.id and w.company_id = p_company and a.at < p_cutoff;
  get diagnostics n_pin = row_count;

  perform set_config('punchclock.purging', 'off', true);

  result := jsonb_build_object('cutoff', p_cutoff, 'punches', n_p, 'corrections', n_c, 'absences', n_abs,
                               'receipts', n_rec, 'access_log', n_log, 'pin_attempts', n_pin);
  -- A manager's delete is always logged; the daily job only when it deleted something.
  if (public.current_worker()).id is not null or n_p + n_c + n_abs + n_rec + n_log + n_pin > 0 then
    insert into public.access_log (company_id, worker_id, action, detail)
      values (p_company, (public.current_worker()).id, 'retention_purge', result);
  end if;
  return result;
end;
$$;

-- ---------------------------------------------------------------- what the manager sees and does

create or replace function public.retention_status()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  me      public.workers := public.require_manager();
  co      public.companies;
  cutoff  timestamptz := now() - interval '4 years';
  oldest  timestamptz;
  due     bigint;
begin
  select * into co from public.companies where id = me.company_id;
  select least((select min(recorded_at) from public.punches where company_id = co.id),
               (select min(recorded_at) from public.correction_actions where company_id = co.id))
    into oldest;
  select (select count(*) from public.punches where company_id = co.id and recorded_at < cutoff)
       + (select count(*) from public.correction_actions where company_id = co.id and recorded_at < cutoff)
    into due;
  return jsonb_build_object(
    'mode', co.retention_mode,
    'legalHold', co.legal_hold,
    'legalHoldNote', co.legal_hold_note,
    'oldest', oldest,
    'due', due,
    'forcedAt', oldest + interval '10 years',
    'lastPurge', (select max(purged_at) from public.chain_anchors where company_id = co.id));
end;
$$;

create or replace function public.admin_set_retention(p_mode text, p_legal_hold boolean, p_note text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me     public.workers := public.require_manager();
  before public.companies;
begin
  if p_mode not in ('ask', 'auto') then
    raise exception 'unknown retention mode';
  end if;
  if p_legal_hold and coalesce(trim(p_note), '') = '' then
    raise exception 'a legal hold needs a reason';
  end if;
  select * into before from public.companies where id = me.company_id;
  update public.companies
    set retention_mode = p_mode, legal_hold = p_legal_hold,
        legal_hold_note = case when p_legal_hold then trim(p_note) else null end
    where id = me.company_id;
  perform public.log_event('retention_updated', jsonb_build_object(
    'before', jsonb_build_object('mode', before.retention_mode, 'legal_hold', before.legal_hold, 'note', before.legal_hold_note),
    'after', jsonb_build_object('mode', p_mode, 'legal_hold', p_legal_hold,
                                'note', case when p_legal_hold then trim(p_note) else null end)));
end;
$$;

-- A manager deletes, now, everything past the 4 years ('ask' mode, or ahead of the daily job).
create or replace function public.retention_purge_now()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare me public.workers := public.require_manager();
begin
  return public.retention_purge(me.company_id, now() - interval '4 years');
end;
$$;

-- ---------------------------------------------------------------- the daily job

-- 'auto' companies lose records at 4 years, 'ask' companies at 10; companies on legal hold keep everything.
create or replace function public.retention_run()
returns void language plpgsql security definer set search_path = public
as $$
declare co public.companies;
begin
  for co in select * from public.companies where not legal_hold loop
    perform public.retention_purge(co.id,
      now() - case co.retention_mode when 'auto' then interval '4 years' else interval '10 years' end);
  end loop;
end;
$$;

-- Scheduled where pg_cron is available (Supabase): the extension is enabled here. Plain Postgres in CI has
-- no scheduler, and the job is simply not created.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('punchclock-retention', '17 3 * * *', 'select public.retention_run()');
  end if;
end;
$$;

-- ---------------------------------------------------------------- integrity check from the anchor

create or replace function public.verify_chains()
returns table (ledger text, ok boolean, checked bigint, broken_at bigint)
language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  me       public.workers := public.current_worker();
  prev     text;
  expected bigint;
  anchor   public.chain_anchors;
  p        public.punches;
  c        public.correction_actions;
begin
  if me.id is null or not public.reads_company(me) then
    raise exception 'not allowed';
  end if;

  ledger := 'punches'; ok := true; checked := 0; broken_at := null;
  select * into anchor from public.chain_anchors a where a.company_id = me.company_id and a.ledger = 'punches';
  prev := coalesce(anchor.hash, repeat('0', 64)); expected := coalesce(anchor.through_seq, 0) + 1;
  for p in select * from public.punches where company_id = me.company_id order by seq loop
    checked := checked + 1;
    if ok and (p.seq <> expected or p.prev_hash <> prev or p.hash <> public.punch_hash(p)) then
      ok := false; broken_at := p.seq;
    end if;
    prev := p.hash; expected := p.seq + 1;
  end loop;
  return next;

  ledger := 'corrections'; ok := true; checked := 0; broken_at := null;
  select * into anchor from public.chain_anchors a where a.company_id = me.company_id and a.ledger = 'corrections';
  prev := coalesce(anchor.hash, repeat('0', 64)); expected := coalesce(anchor.through_seq, 0) + 1;
  for c in select * from public.correction_actions where company_id = me.company_id order by seq loop
    checked := checked + 1;
    if ok and (c.seq <> expected or c.prev_hash <> prev or c.hash <> public.correction_hash(c)) then
      ok := false; broken_at := c.seq;
    end if;
    prev := c.hash; expected := c.seq + 1;
  end loop;
  return next;

  perform public.log_event('verify');
end;
$$;

revoke execute on function public.retention_purge(uuid, timestamptz), public.retention_run() from public, anon, authenticated;
grant execute on function public.retention_status(), public.admin_set_retention(text, boolean, text),
  public.retention_purge_now() to authenticated;
