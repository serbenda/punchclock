-- punchclock: workers' representatives.
--
-- Draft royal decree on working-time records, art. 6.2: the workers' legal
-- representatives can see and copy every record and every change, at any time.
-- Art. 4.b: when a worker disagrees with a change, the representatives must be
-- informed.
--
--   * New role 'representative' (works council member or staff delegate). It
--     reads the punches, the corrections and the staff names of its company,
--     with no time limit, and can run the integrity check and export.
--   * It cannot punch, correct, or see absences (they include sick leave,
--     which is health data), receipts or the access log: only what the
--     working-time record itself contains (GDPR art. 5.1.c).
--   * A delegate who also works there has two staff records: their own, to
--     clock in, and the representative one.
--   * When a worker rejects a manager's correction, the access log records
--     that the representatives were informed, and the app shows it to them.

-- ---------------------------------------------------------------- role

alter table public.workers drop constraint workers_role_check;
alter table public.workers add constraint workers_role_check
  check (role in ('worker', 'manager', 'inspector', 'kiosk', 'representative'));
alter table public.workers drop constraint workers_role_schedule_check;
alter table public.workers add constraint workers_role_schedule_check
  check ((role in ('inspector', 'kiosk', 'representative')) = (schedule is null));

-- Who may read the whole company's record (Workers' Statute art. 34.9).
create or replace function public.reads_company(w public.workers)
returns boolean language sql immutable set search_path = public
as $$
  select coalesce(w.role in ('manager', 'inspector', 'representative'), false)
$$;
grant execute on function public.reads_company(public.workers) to authenticated;

-- ---------------------------------------------------------------- read access

drop policy "colleagues visible to managers, inspectors and the tablet; self to workers" on public.workers;
create policy "colleagues visible to those who read the record and the tablet; self to workers" on public.workers
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and (public.reads_company(public.current_worker())
         or (public.current_worker()).role = 'kiosk'
         or id = (public.current_worker()).id)
  );

drop policy "read punches" on public.punches;
create policy "read punches" on public.punches
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and (public.reads_company(public.current_worker()) or worker_id = (public.current_worker()).id)
  );

drop policy "read corrections" on public.correction_actions;
create policy "read corrections" on public.correction_actions
  for select to authenticated using (
    company_id = (public.current_worker()).company_id
    and (public.reads_company(public.current_worker()) or worker_id = (public.current_worker()).id)
  );

-- ---------------------------------------------------------------- integrity check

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
  if me.id is null or not public.reads_company(me) then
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

-- ---------------------------------------------------------------- disputes reach the representatives

-- Runs after the correction step is sealed, so the status already includes it.
create or replace function public.inform_representatives()
returns trigger language plpgsql security definer set search_path = public
as $$
declare reps integer;
begin
  if new.action = 'reject' and public.correction_status(new.correction_id) = 'disputed' then
    select count(*) into reps from public.workers
      where company_id = new.company_id and role = 'representative' and active;
    insert into public.access_log (company_id, worker_id, action, detail)
    values (new.company_id, new.by_worker, 'dispute_to_representatives',
            jsonb_build_object('correction', new.correction_id, 'worker', new.worker_id, 'representatives', reps));
  end if;
  return null;
end;
$$;

create trigger correction_actions_inform_representatives
  after insert on public.correction_actions
  for each row execute function public.inform_representatives();

-- ---------------------------------------------------------------- admin panel

create or replace function public.admin_save_worker(
  p_id uuid, p_name text, p_role text, p_schedule text, p_weekly_hours numeric
)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  me     public.workers := public.require_manager();
  before public.workers;
  saved  public.workers;
  staff  boolean := p_role in ('worker', 'manager');
begin
  if coalesce(trim(p_name), '') = '' then
    raise exception 'a name is required';
  end if;
  if p_role not in ('worker', 'manager', 'inspector', 'kiosk', 'representative') then
    raise exception 'unknown role %', p_role;
  end if;
  if staff and (p_schedule not in ('full', 'part') or p_weekly_hours is null or p_weekly_hours <= 0 or p_weekly_hours > 40) then
    raise exception 'staff need a contract type and weekly hours between 1 and 40';
  end if;

  if p_id is null then
    insert into public.workers (company_id, name, role, schedule, weekly_hours)
    values (me.company_id, trim(p_name), p_role,
            case when staff then p_schedule end, case when staff then p_weekly_hours end)
    returning * into saved;
    perform public.log_event('worker_created', jsonb_build_object('worker', saved.id, 'after', public.worker_json(saved)));
  else
    select * into before from public.workers where id = p_id and company_id = me.company_id;
    if before.id is null then
      raise exception 'unknown worker';
    end if;
    if before.id = me.id and p_role <> 'manager' then
      raise exception 'you cannot remove your own manager role';
    end if;
    update public.workers set
      name = trim(p_name), role = p_role,
      schedule = case when staff then p_schedule end,
      weekly_hours = case when staff then p_weekly_hours end
    where id = p_id
    returning * into saved;
    perform public.log_event('worker_updated', jsonb_build_object(
      'worker', saved.id, 'before', public.worker_json(before), 'after', public.worker_json(saved)));
  end if;
  return saved.id;
end;
$$;

revoke execute on function public.inform_representatives() from public, anon, authenticated;

-- Fixed search_path on the helper added in 003 (Supabase security advisor).
alter function public.worker_json(public.workers) set search_path = public;
