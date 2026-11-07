-- punchclock · migration 002
--
-- Adds, all enforced in the database:
--   * Bar tablet ("kiosk"): a device account; each worker clocks in on it with
--     their own PIN (bcrypt-hashed, 5 failed attempts lock the PIN for 15 min).
--   * Rotating QR code: the tablet shows a code that changes every 30 s;
--     clocking in from a phone requires scanning it (proof of presence, no GPS).
--   * Optional "presence required" per company: phones alone can't clock in.
--   * Labour Inspectorate access on demand: inspector accounts only work while
--     a manager has granted access (with an expiry date).
--   * Access log: who verified, exported or changed access, append-only.
--   * Two-factor authentication for managers: once a manager enrols a factor,
--     their account only works in sessions that passed it (aal2).
--   * Absences (holidays, sick leave, leave, public holidays): append-only,
--     cancelled by a new row, never deleted.
--   * Monthly summary receipts: the worker acknowledges the summary they got.

-- ---------------------------------------------------------------- workers and companies

alter table public.workers drop constraint workers_role_check;
alter table public.workers add constraint workers_role_check
  check (role in ('worker', 'manager', 'inspector', 'kiosk'));
alter table public.workers drop constraint workers_check;
alter table public.workers add constraint workers_role_schedule_check
  check ((role in ('inspector', 'kiosk')) = (schedule is null));
alter table public.workers add column access_until timestamptz;

alter table public.companies add column require_presence boolean not null default false;

-- PIN hashes live in their own table with no grants at all: not even the
-- worker can read their own hash back.
create table public.worker_pins (
  worker_id  uuid primary key references public.workers (id),
  pin_hash   text not null,
  updated_at timestamptz not null default now()
);

create table public.pin_attempts (
  id              bigint generated always as identity primary key,
  worker_id       uuid not null references public.workers (id),
  kiosk_worker_id uuid not null references public.workers (id),
  ok              boolean not null,
  at              timestamptz not null default now()
);
create index on public.pin_attempts (worker_id, at);

create table public.kiosk_secrets (
  company_id uuid primary key references public.companies (id),
  secret     bytea not null default extensions.gen_random_bytes(32)
);

alter table public.worker_pins   enable row level security;
alter table public.pin_attempts  enable row level security;
alter table public.kiosk_secrets enable row level security;

-- ---------------------------------------------------------------- who is calling

-- Inspectors only while access is granted; managers with a verified second
-- factor only in sessions that passed it.
create or replace function public.current_worker()
returns public.workers
language sql stable security definer set search_path = public
as $$
  select w.* from public.workers w
  where w.auth_user_id = auth.uid()
    and w.active
    and (w.role <> 'inspector' or w.access_until > now())
    and (
      w.role <> 'manager'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    )
$$;

-- ---------------------------------------------------------------- access log

create table public.access_log (
  id         bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id),
  worker_id  uuid references public.workers (id),
  action     text not null,
  detail     jsonb not null default '{}',
  at         timestamptz not null default now()
);
create index on public.access_log (company_id, at desc);

create trigger access_log_append_only
  before update or delete on public.access_log
  for each row execute function public.forbid_change();

alter table public.access_log enable row level security;
create policy "managers and inspectors read the log" on public.access_log
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and (public.current_worker()).role in ('manager', 'inspector')
  );

create or replace function public.log_event(p_action text, p_detail jsonb default '{}')
returns void language plpgsql security definer set search_path = public
as $$
declare me public.workers := public.current_worker();
begin
  if me.id is not null then
    insert into public.access_log (company_id, worker_id, action, detail)
    values (me.company_id, me.id, p_action, coalesce(p_detail, '{}'));
  end if;
end;
$$;

-- Events the web app reports (logins, exports, printed summaries).
create or replace function public.log_access(p_action text, p_detail jsonb default '{}')
returns void language plpgsql security definer set search_path = public
as $$
begin
  if p_action not in ('login', 'export_punches', 'export_corrections', 'print_summary') then
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_event(p_action, p_detail);
end;
$$;

-- ---------------------------------------------------------------- punches: how they were made

alter table public.punches add column via text not null default 'app'
  check (via in ('app', 'kiosk', 'qr'));

create or replace function public.punch_hash(p public.punches)
returns text language sql stable set search_path = public, extensions
as $$
  select encode(extensions.digest(concat_ws('|',
    p.seq, p.company_id, p.id, p.worker_id, p.type, public.ts_text(p.at), public.ts_text(p.recorded_at),
    p.mode, p.via, p.prev_hash
  ), 'sha256'), 'hex')
$$;

-- The tablet and QR functions set these transaction-local flags; a plain
-- insert from the app is always 'app' for the caller themselves.
create or replace function public.seal_punch()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  caller    public.workers := public.current_worker();
  me        public.workers;
  via_flag  text := coalesce(nullif(current_setting('punchclock.via', true), ''), 'app');
  acting    uuid := nullif(current_setting('punchclock.acting_worker', true), '')::uuid;
  presence  boolean;
  last_type text;
  last_row  public.punches;
begin
  if caller.id is null then
    raise exception 'not signed in';
  end if;

  if via_flag = 'kiosk' then
    if caller.role <> 'kiosk' or acting is null then
      raise exception 'only the bar tablet can clock in for others';
    end if;
    select * into me from public.workers
      where id = acting and company_id = caller.company_id and active and role in ('worker', 'manager');
  else
    me := caller;
  end if;

  if me.id is null or me.role not in ('worker', 'manager') or new.worker_id is distinct from me.id then
    raise exception 'you can only clock in for yourself';
  end if;

  select require_presence into presence from public.companies where id = me.company_id;
  if presence and via_flag = 'app' then
    raise exception 'presence required: clock in on the bar tablet or scan its QR code';
  end if;

  select type into last_type from public.punches
    where worker_id = me.id order by at desc, seq desc limit 1;
  if not (
       (coalesce(last_type, 'clock_out') = 'clock_out' and new.type = 'clock_in')
    or (last_type in ('clock_in', 'break_end') and new.type in ('break_start', 'clock_out'))
    or (last_type = 'break_start' and new.type = 'break_end')
  ) then
    raise exception 'punch % is not allowed after %', new.type, coalesce(last_type, 'nothing');
  end if;

  perform pg_advisory_xact_lock(hashtext('punches:' || me.company_id::text));
  select * into last_row from public.punches
    where company_id = me.company_id order by seq desc limit 1;

  new.company_id  := me.company_id;
  new.at          := now();
  new.recorded_at := now();
  new.via         := via_flag;
  new.seq         := coalesce(last_row.seq, 0) + 1;
  new.prev_hash   := coalesce(last_row.hash, repeat('0', 64));
  new.hash        := public.punch_hash(new);
  return new;
end;
$$;

-- Worker state from their latest punch: 'out', 'working' or 'break'.
create or replace function public.worker_state(p_worker uuid)
returns jsonb language sql stable security definer set search_path = public
as $$
  select case
    when p.type is null or p.type = 'clock_out' then jsonb_build_object('state', 'out')
    when p.type = 'break_start' then jsonb_build_object('state', 'break', 'since', p.at)
    else jsonb_build_object('state', 'working',
      'since', (select max(at) from public.punches where worker_id = p_worker and type = 'clock_in'))
  end
  from (select null) as one
  left join lateral (
    select type, at from public.punches where worker_id = p_worker order by at desc, seq desc limit 1
  ) p on true
$$;

-- ---------------------------------------------------------------- PIN and the bar tablet

create or replace function public.set_my_pin(p_pin text)
returns void language plpgsql security definer set search_path = public, extensions
as $$
declare me public.workers := public.current_worker();
begin
  if me.id is null or me.role not in ('worker', 'manager') then
    raise exception 'not allowed';
  end if;
  if p_pin !~ '^[0-9]{4,6}$' then
    raise exception 'the PIN must have 4 to 6 digits';
  end if;
  insert into public.worker_pins (worker_id, pin_hash, updated_at)
  values (me.id, extensions.crypt(p_pin, extensions.gen_salt('bf')), now())
  on conflict (worker_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  perform public.log_event('pin_changed');
end;
$$;

create or replace function public.has_pin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.worker_pins where worker_id = (public.current_worker()).id) $$;

-- Checks a PIN typed on the tablet. Never raises on a wrong PIN, so the failed
-- attempt is committed and counts towards the lock.
create or replace function public.kiosk_verify(p_worker uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions
as $$
declare
  kiosk  public.workers := public.current_worker();
  target public.workers;
  pin_ok boolean;
begin
  if kiosk.id is null or kiosk.role <> 'kiosk' then
    raise exception 'only the bar tablet can do this';
  end if;
  select * into target from public.workers
    where id = p_worker and company_id = kiosk.company_id and active and role in ('worker', 'manager');
  if target.id is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_worker');
  end if;
  if (select count(*) from public.pin_attempts
      where worker_id = p_worker and not ok and at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'reason', 'locked');
  end if;
  pin_ok := exists (select 1 from public.worker_pins
                where worker_id = p_worker and pin_hash = extensions.crypt(p_pin, pin_hash));
  insert into public.pin_attempts (worker_id, kiosk_worker_id, ok) values (p_worker, kiosk.id, pin_ok);
  if not pin_ok then
    return jsonb_build_object('ok', false, 'reason', 'wrong_pin');
  end if;
  return jsonb_build_object('ok', true, 'name', target.name) || public.worker_state(p_worker);
end;
$$;

create or replace function public.kiosk_punch(p_worker uuid, p_pin text, p_type text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  check_result jsonb := public.kiosk_verify(p_worker, p_pin);
  inserted     public.punches;
begin
  if not (check_result ->> 'ok')::boolean then
    return check_result;
  end if;
  perform set_config('punchclock.via', 'kiosk', true);
  perform set_config('punchclock.acting_worker', p_worker::text, true);
  insert into public.punches (worker_id, type) values (p_worker, p_type) returning * into inserted;
  perform set_config('punchclock.via', '', true);
  perform set_config('punchclock.acting_worker', '', true);
  return jsonb_build_object('ok', true, 'at', inserted.at, 'type', inserted.type, 'name', check_result ->> 'name');
end;
$$;

-- ---------------------------------------------------------------- rotating QR code

create or replace function public.qr_code_for(p_company uuid, p_window bigint)
returns text language sql stable security definer set search_path = public, extensions
as $$
  select substr(encode(extensions.hmac(
    convert_to(p_company::text || ':' || p_window, 'UTF8'),
    (select secret from public.kiosk_secrets where company_id = p_company),
    'sha256'), 'hex'), 1, 10)
$$;

-- Shown on the tablet; changes every 30 seconds.
create or replace function public.kiosk_qr()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  kiosk public.workers := public.current_worker();
  w     bigint := floor(extract(epoch from now()) / 30);
begin
  if kiosk.id is null or kiosk.role <> 'kiosk' then
    raise exception 'only the bar tablet can do this';
  end if;
  insert into public.kiosk_secrets (company_id) values (kiosk.company_id) on conflict do nothing;
  return jsonb_build_object('code', public.qr_code_for(kiosk.company_id, w),
                            'expires_at', to_timestamp((w + 1) * 30));
end;
$$;

-- Clocking in from a phone after scanning the tablet's code (valid up to 60 s).
create or replace function public.punch_with_code(p_type text, p_code text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  me  public.workers := public.current_worker();
  w   bigint := floor(extract(epoch from now()) / 30);
  inserted public.punches;
begin
  if me.id is null or me.role not in ('worker', 'manager') then
    raise exception 'not allowed';
  end if;
  if p_code is null or p_code not in (public.qr_code_for(me.company_id, w), public.qr_code_for(me.company_id, w - 1)) then
    return jsonb_build_object('ok', false, 'reason', 'expired_code');
  end if;
  perform set_config('punchclock.via', 'qr', true);
  insert into public.punches (worker_id, type) values (me.id, p_type) returning * into inserted;
  perform set_config('punchclock.via', '', true);
  return jsonb_build_object('ok', true, 'at', inserted.at, 'type', inserted.type, 'id', inserted.id);
end;
$$;

-- ---------------------------------------------------------------- inspectorate access on demand

create or replace function public.set_inspector_access(p_worker uuid, p_days integer)
returns timestamptz language plpgsql security definer set search_path = public
as $$
declare
  me     public.workers := public.current_worker();
  until_ timestamptz := case when p_days > 0 then now() + make_interval(days => least(p_days, 90)) else now() end;
begin
  if me.id is null or me.role <> 'manager' then
    raise exception 'only a manager can grant access to the inspectorate';
  end if;
  update public.workers set access_until = until_
    where id = p_worker and company_id = me.company_id and role = 'inspector';
  if not found then
    raise exception 'unknown inspector account';
  end if;
  perform public.log_event(case when p_days > 0 then 'inspector_access_granted' else 'inspector_access_revoked' end,
                           jsonb_build_object('inspector', p_worker, 'until', until_));
  return until_;
end;
$$;

-- The integrity check now leaves a trace in the log (hence volatile).
create or replace function public.verify_chains()
returns table (ledger text, ok boolean, checked bigint, broken_at bigint)
language plpgsql volatile security definer set search_path = public, extensions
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

  perform public.log_event('verify');
end;
$$;

-- ---------------------------------------------------------------- absences

create table public.absences (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id),
  worker_id   uuid not null references public.workers (id),
  kind        text not null check (kind in ('vacation', 'sick_leave', 'leave', 'holiday', 'other')),
  from_date   date not null,
  to_date     date not null,
  note        text,
  cancels     uuid references public.absences (id),
  by_worker   uuid not null references public.workers (id),
  recorded_at timestamptz not null default now(),
  check (to_date >= from_date)
);
create index on public.absences (worker_id, from_date);

create or replace function public.seal_absence()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  me       public.workers := public.current_worker();
  original public.absences;
begin
  if me.id is null or me.role <> 'manager' then
    raise exception 'only a manager can record absences';
  end if;
  if new.cancels is not null then
    select * into original from public.absences where id = new.cancels and company_id = me.company_id and cancels is null;
    if original.id is null then raise exception 'unknown absence'; end if;
    new.worker_id := original.worker_id; new.kind := original.kind;
    new.from_date := original.from_date; new.to_date := original.to_date;
  elsif not exists (select 1 from public.workers where id = new.worker_id and company_id = me.company_id
                    and role in ('worker', 'manager')) then
    raise exception 'unknown worker';
  end if;
  new.company_id := me.company_id;
  new.by_worker := me.id;
  new.recorded_at := now();
  return new;
end;
$$;

create trigger absences_seal before insert on public.absences
  for each row execute function public.seal_absence();
create trigger absences_append_only before update or delete on public.absences
  for each row execute function public.forbid_change();

alter table public.absences enable row level security;
create policy "read absences" on public.absences
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and ((public.current_worker()).role in ('manager', 'inspector') or worker_id = (public.current_worker()).id)
  );
create policy "managers record absences" on public.absences
  for insert to authenticated with check ((public.current_worker()).role = 'manager');

-- ---------------------------------------------------------------- monthly summary receipts

create table public.summary_receipts (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id),
  worker_id       uuid not null references public.workers (id),
  month           text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  summary_hash    text not null,
  acknowledged_at timestamptz not null default now(),
  unique (worker_id, month, summary_hash)
);

create or replace function public.seal_receipt()
returns trigger language plpgsql security definer set search_path = public
as $$
declare me public.workers := public.current_worker();
begin
  if me.id is null or me.role not in ('worker', 'manager') or new.worker_id is distinct from me.id then
    raise exception 'you can only acknowledge your own summary';
  end if;
  new.company_id := me.company_id;
  new.acknowledged_at := now();
  return new;
end;
$$;

create trigger summary_receipts_seal before insert on public.summary_receipts
  for each row execute function public.seal_receipt();
create trigger summary_receipts_append_only before update or delete on public.summary_receipts
  for each row execute function public.forbid_change();

alter table public.summary_receipts enable row level security;
create policy "read receipts" on public.summary_receipts
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and ((public.current_worker()).role in ('manager', 'inspector') or worker_id = (public.current_worker()).id)
  );
create policy "acknowledge own summary" on public.summary_receipts
  for insert to authenticated with check (worker_id = (public.current_worker()).id);

-- ---------------------------------------------------------------- the tablet sees names

drop policy "colleagues visible to managers and inspectors, self to workers" on public.workers;
create policy "colleagues visible to managers, inspectors and the tablet; self to workers" on public.workers
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and ((public.current_worker()).role in ('manager', 'inspector', 'kiosk') or id = (public.current_worker()).id)
  );

-- ---------------------------------------------------------------- privileges

revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on public.worker_pins, public.pin_attempts, public.kiosk_secrets from anon, authenticated;
revoke all on public.access_log, public.absences, public.summary_receipts from anon;
revoke update, delete, truncate on public.access_log, public.absences, public.summary_receipts from authenticated;

grant select on public.access_log to authenticated;
grant select, insert on public.absences, public.summary_receipts to authenticated;

grant execute on function
  public.current_worker(),
  public.verify_chains(),
  public.log_access(text, jsonb),
  public.set_my_pin(text),
  public.has_pin(),
  public.kiosk_verify(uuid, text),
  public.kiosk_punch(uuid, text, text),
  public.kiosk_qr(),
  public.punch_with_code(text, text),
  public.set_inspector_access(uuid, integer)
to authenticated;

alter function public.ts_text(timestamptz) set search_path = public;
