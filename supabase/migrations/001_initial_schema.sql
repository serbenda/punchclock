-- punchclock · phase 2 schema for Supabase (Postgres 15+)
--
-- Applied to the test project in Frankfurt (eu-central-1) on 2026-11-07.
-- This is the database the demo's DemoStore is replaced with. It enforces in the database what the demo only detects:
--
--   * Server time: `at` and `recorded_at` are set by the database (`now()`),
--     never by the device. Corrections are the only way to state another time.
--   * Append-only: UPDATE and DELETE raise an error for every role.
--   * Hash chain per company: each row stores sha256(row fields + previous hash).
--   * Row Level Security: workers see their own rows; managers and the
--     inspectorate see their company's rows. Inspectors cannot write.
--   * Correction rules: only "the other party" can accept or reject; only a
--     manager can enforce over a worker's disagreement (draft Royal Decree art. 4.b).
--
-- Run it in the Supabase SQL editor of a project created in an EU region.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables

create table public.companies (
  id   uuid primary key default gen_random_uuid(),
  name text not null
);

-- Data minimisation (GDPR art. 5.1.c): no national ID, address or photo.
create table public.workers (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id),
  auth_user_id uuid unique references auth.users (id),
  name         text not null,
  role         text not null check (role in ('worker', 'manager', 'inspector')),
  schedule     text check (schedule in ('full', 'part')),
  weekly_hours numeric(4, 1) check (weekly_hours > 0 and weekly_hours <= 40),
  active       boolean not null default true,
  check ((role = 'inspector') = (schedule is null))
);

create table public.punches (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id),
  seq         bigint not null,
  worker_id   uuid not null references public.workers (id),
  type        text not null check (type in ('clock_in', 'break_start', 'break_end', 'clock_out')),
  at          timestamptz not null default now(),
  recorded_at timestamptz not null default now(),
  mode        text not null default 'onsite' check (mode in ('onsite', 'remote')),
  prev_hash   text not null,
  hash        text not null,
  unique (company_id, seq)
);

create table public.correction_actions (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id),
  seq             bigint not null,
  correction_id   uuid not null,
  action          text not null check (action in ('propose', 'accept', 'reject', 'enforce', 'withdraw')),
  kind            text check (kind in ('amend', 'add', 'void')),
  worker_id       uuid not null references public.workers (id),
  target_punch_id uuid references public.punches (id),
  punch_type      text check (punch_type in ('clock_in', 'break_start', 'break_end', 'clock_out')),
  at              timestamptz,
  by_worker       uuid not null references public.workers (id),
  note            text,
  recorded_at     timestamptz not null default now(),
  prev_hash       text not null,
  hash            text not null,
  unique (company_id, seq)
);

create index on public.punches (worker_id, at);
create index on public.correction_actions (correction_id, seq);

-- ---------------------------------------------------------------- hash helpers

-- Timestamps are hashed in a fixed UTC format so the hash never depends on the
-- session's time zone or date style.
create or replace function public.ts_text(t timestamptz)
returns text language sql immutable
as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') $$;

create or replace function public.punch_hash(p public.punches)
returns text language sql stable set search_path = public, extensions
as $$
  select encode(extensions.digest(concat_ws('|',
    p.seq, p.company_id, p.id, p.worker_id, p.type, public.ts_text(p.at), public.ts_text(p.recorded_at),
    p.mode, p.prev_hash
  ), 'sha256'), 'hex')
$$;

create or replace function public.correction_hash(c public.correction_actions)
returns text language sql stable set search_path = public, extensions
as $$
  select encode(extensions.digest(concat_ws('|',
    c.seq, c.company_id, c.id, c.correction_id, c.action, c.kind, c.worker_id, c.target_punch_id,
    c.punch_type, public.ts_text(c.at), c.by_worker, c.note, public.ts_text(c.recorded_at), c.prev_hash
  ), 'sha256'), 'hex')
$$;

-- ---------------------------------------------------------------- helpers

create or replace function public.current_worker()
returns public.workers
language sql stable security definer set search_path = public
as $$
  select * from public.workers where auth_user_id = auth.uid() and active
$$;

-- ---------------------------------------------------------------- append-only

create or replace function public.forbid_change()
returns trigger language plpgsql
as $$
begin
  raise exception 'punchclock records are append-only: % is not allowed on %', tg_op, tg_table_name;
end;
$$;

create trigger punches_append_only
  before update or delete on public.punches
  for each row execute function public.forbid_change();

create trigger correction_actions_append_only
  before update or delete on public.correction_actions
  for each row execute function public.forbid_change();

revoke update, delete, truncate on public.punches, public.correction_actions from anon, authenticated;

-- Explicit grants: the project is created with "Automatically expose new tables"
-- turned off, so only what is granted here is reachable through the Data API.
-- Anonymous visitors get nothing; signed-in users are further limited by RLS below.
revoke all on public.companies, public.workers, public.punches, public.correction_actions from anon;
grant usage on schema public to authenticated;
grant select on public.companies, public.workers to authenticated;
grant select, insert on public.punches, public.correction_actions to authenticated;
grant execute on function public.current_worker() to authenticated;

-- ---------------------------------------------------------------- punches: time, sequence, chain

create or replace function public.seal_punch()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  me        public.workers := public.current_worker();
  last_type text;
  last_row  public.punches;
begin
  if me.id is null or me.role = 'inspector' or new.worker_id <> me.id then
    raise exception 'you can only clock in for yourself';
  end if;

  -- Only the punches that make sense right now (same rule as the app's buttons).
  select type into last_type from public.punches
    where worker_id = me.id order by at desc, seq desc limit 1;
  if not (
       (coalesce(last_type, 'clock_out') = 'clock_out' and new.type = 'clock_in')
    or (last_type in ('clock_in', 'break_end') and new.type in ('break_start', 'clock_out'))
    or (last_type = 'break_start' and new.type = 'break_end')
  ) then
    raise exception 'punch % is not allowed after %', new.type, coalesce(last_type, 'nothing');
  end if;

  -- One chain per company: serialise inserts so seq and prev_hash never collide.
  perform pg_advisory_xact_lock(hashtext('punches:' || me.company_id::text));
  select * into last_row from public.punches
    where company_id = me.company_id order by seq desc limit 1;

  new.company_id  := me.company_id;
  new.at          := now();   -- server time, whatever the device sent
  new.recorded_at := now();
  new.seq         := coalesce(last_row.seq, 0) + 1;
  new.prev_hash   := coalesce(last_row.hash, repeat('0', 64));
  new.hash := public.punch_hash(new);
  return new;
end;
$$;

create trigger punches_seal
  before insert on public.punches
  for each row execute function public.seal_punch();

-- ---------------------------------------------------------------- corrections: rules and chain

-- Mirrors deriveCorrections() in js/corrections.js.
create or replace function public.correction_status(p_correction uuid)
returns text language plpgsql stable
as $$
declare
  status   text := null;
  by_owner boolean;
  r        record;
begin
  for r in select * from public.correction_actions where correction_id = p_correction order by seq loop
    if r.action = 'propose' then
      status := 'pending';
      by_owner := r.by_worker = r.worker_id;
    elsif r.action = 'accept' and status = 'pending' then
      status := 'applied';
    elsif r.action = 'reject' and status = 'pending' then
      status := case when by_owner then 'rejected' else 'disputed' end;
    elsif r.action = 'enforce' and status = 'disputed' then
      status := 'applied';
    elsif r.action = 'withdraw' and status in ('pending', 'disputed') then
      status := 'withdrawn';
    end if;
  end loop;
  return status;
end;
$$;

create or replace function public.seal_correction_action()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  me       public.workers := public.current_worker();
  proposal public.correction_actions;
  status   text;
  last_row public.correction_actions;
begin
  if me.id is null or me.role = 'inspector' then
    raise exception 'not allowed';
  end if;
  new.by_worker := me.id;

  if new.action = 'propose' then
    if new.kind is null or coalesce(trim(new.note), '') = '' then
      raise exception 'a proposal needs a kind and a reason';
    end if;
    if me.role <> 'manager' and new.worker_id <> me.id then
      raise exception 'workers can only correct their own records';
    end if;
    if new.kind in ('amend', 'add') and (new.at is null or new.at > now()) then
      raise exception 'a correct time in the past is required';
    end if;
    if new.kind in ('amend', 'void') and not exists (
      select 1 from public.punches where id = new.target_punch_id and worker_id = new.worker_id
    ) then
      raise exception 'the punch to correct does not belong to that worker';
    end if;
  else
    select * into proposal from public.correction_actions
      where correction_id = new.correction_id and action = 'propose';
    if proposal.id is null then raise exception 'unknown correction'; end if;
    status := public.correction_status(new.correction_id);
    new.worker_id := proposal.worker_id;

    if new.action in ('accept', 'reject') then
      if status <> 'pending' or me.id = proposal.by_worker then
        raise exception 'only the other party can answer a pending correction';
      end if;
      if proposal.by_worker = proposal.worker_id and me.role <> 'manager' then
        raise exception 'a manager must answer a worker''s proposal';
      end if;
      if proposal.by_worker <> proposal.worker_id and me.id <> proposal.worker_id then
        raise exception 'the affected worker must answer a manager''s proposal';
      end if;
      if new.action = 'reject' and coalesce(trim(new.note), '') = '' then
        raise exception 'a rejection needs a reason';
      end if;
    elsif new.action = 'enforce' then
      if status <> 'disputed' or me.role <> 'manager' then
        raise exception 'only a manager can apply a disputed correction';
      end if;
    elsif new.action = 'withdraw' then
      if me.id <> proposal.by_worker or status not in ('pending', 'disputed') then
        raise exception 'only the proposer can withdraw an open correction';
      end if;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('corrections:' || me.company_id::text));
  select * into last_row from public.correction_actions
    where company_id = me.company_id order by seq desc limit 1;

  new.company_id  := me.company_id;
  new.recorded_at := now();
  new.seq         := coalesce(last_row.seq, 0) + 1;
  new.prev_hash   := coalesce(last_row.hash, repeat('0', 64));
  new.hash := public.correction_hash(new);
  return new;
end;
$$;

create trigger correction_actions_seal
  before insert on public.correction_actions
  for each row execute function public.seal_correction_action();

-- ---------------------------------------------------------------- row level security

alter table public.companies          enable row level security;
alter table public.workers            enable row level security;
alter table public.punches            enable row level security;
alter table public.correction_actions enable row level security;

create policy "own company" on public.companies
  for select to authenticated using (id = (public.current_worker()).company_id);

create policy "colleagues visible to managers and inspectors, self to workers" on public.workers
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and ((public.current_worker()).role in ('manager', 'inspector') or id = (public.current_worker()).id)
  );

create policy "read punches" on public.punches
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and ((public.current_worker()).role in ('manager', 'inspector') or worker_id = (public.current_worker()).id)
  );

create policy "clock in for yourself" on public.punches
  for insert to authenticated with check (worker_id = (public.current_worker()).id);

create policy "read corrections" on public.correction_actions
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and ((public.current_worker()).role in ('manager', 'inspector') or worker_id = (public.current_worker()).id)
  );

create policy "write correction steps" on public.correction_actions
  for insert to authenticated with check ((public.current_worker()).role in ('worker', 'manager'));

-- Defined after the grants block above, so granted here.
grant execute on function public.correction_status(uuid) to authenticated;

-- ---------------------------------------------------------------- integrity check

-- Recomputes both hash chains of the caller's company (managers and inspectors only).
create or replace function public.verify_chains()
returns table (ledger text, ok boolean, checked bigint, broken_at bigint)
language plpgsql stable security definer set search_path = public, extensions
as $$
declare
  me       public.workers := public.current_worker();
  prev     text;
  expected bigint;
  p        public.punches;
  c        public.correction_actions;
begin
  if me.id is null or me.role not in ('manager', 'inspector') then
    raise exception 'not allowed';
  end if;

  ledger := 'punches'; ok := true; checked := 0; broken_at := null;
  prev := repeat('0', 64); expected := 1;
  for p in select * from public.punches where company_id = me.company_id order by seq loop
    checked := checked + 1;
    if ok and (p.seq <> expected or p.prev_hash <> prev or p.hash <> public.punch_hash(p)) then
      ok := false; broken_at := p.seq;
    end if;
    prev := p.hash; expected := p.seq + 1;
  end loop;
  return next;

  ledger := 'corrections'; ok := true; checked := 0; broken_at := null;
  prev := repeat('0', 64); expected := 1;
  for c in select * from public.correction_actions where company_id = me.company_id order by seq loop
    checked := checked + 1;
    if ok and (c.seq <> expected or c.prev_hash <> prev or c.hash <> public.correction_hash(c)) then
      ok := false; broken_at := c.seq;
    end if;
    prev := c.hash; expected := c.seq + 1;
  end loop;
  return next;
end;
$$;

grant execute on function public.verify_chains() to authenticated;

-- ---------------------------------------------------------------- hardening

-- Fixed search_path on every function.
alter function public.ts_text(timestamptz) set search_path = public;
alter function public.forbid_change() set search_path = public;
alter function public.correction_status(uuid) set search_path = public;

-- Nothing is callable by default. Trigger functions run as triggers regardless
-- of EXECUTE, and helpers run inside SECURITY DEFINER functions as the owner.
revoke execute on all functions in schema public from public, anon, authenticated;

-- Signed-in users need only these two: current_worker() is used by the RLS
-- policies, and verify_chains() is the integrity check (managers and
-- inspectors only, enforced inside the function).
grant execute on function public.current_worker() to authenticated;
grant execute on function public.verify_chains() to authenticated;

-- Functions created later are not callable unless granted explicitly.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------- retention (4 years)

-- Workers' Statute art. 34.9 requires keeping records for 4 years; GDPR asks
-- not to keep them longer than needed. Deletion after the period runs as the
-- table owner from a scheduled job, temporarily bypassing the append-only
-- triggers, and only after the monthly archive (Cloud Storage with a 4-year
-- retention lock) holds a copy. Left out of this first version on purpose:
-- confirm the exact period with the payroll advisor first.
