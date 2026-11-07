-- punchclock · migration 003: administration panel
--
-- Managers administer their own company from the app:
--   * company name and "presence required";
--   * staff records: add, edit (role, contract, weekly hours), deactivate;
--   * PINs: clear one (the person creates a new one) or unlock it after failures.
-- Login accounts are created by the `admin-accounts` Edge Function, which runs
-- with the service role on the server and is the only place that key exists.
-- Every change is written to the access log with the before and after values.

-- ---------------------------------------------------------------- PIN lock

-- A successful PIN (or a manager's unlock) resets the count of failures.
create or replace function public.pin_locked(p_worker uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select count(*) >= 5 from public.pin_attempts a
  where a.worker_id = p_worker and not a.ok
    and a.at > greatest(now() - interval '15 minutes',
                        coalesce((select max(at) from public.pin_attempts where worker_id = p_worker and ok), '-infinity'))
$$;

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
  if public.pin_locked(p_worker) then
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

-- ---------------------------------------------------------------- helpers

create or replace function public.require_manager()
returns public.workers language plpgsql stable security definer set search_path = public
as $$
declare me public.workers := public.current_worker();
begin
  if me.id is null or me.role <> 'manager' then
    raise exception 'only a manager can administer the company';
  end if;
  return me;
end;
$$;

create or replace function public.worker_json(w public.workers)
returns jsonb language sql immutable
as $$
  select jsonb_build_object('name', w.name, 'role', w.role, 'schedule', w.schedule,
                            'weekly_hours', w.weekly_hours, 'active', w.active)
$$;

-- ---------------------------------------------------------------- staff list

create or replace function public.admin_staff()
returns table (
  id uuid, name text, role text, schedule text, weekly_hours numeric, active boolean,
  access_until timestamptz, email text, account_confirmed boolean, has_pin boolean, pin_locked boolean
)
language plpgsql stable security definer set search_path = public, auth
as $$
declare me public.workers := public.require_manager();
begin
  return query
    select w.id, w.name, w.role, w.schedule, w.weekly_hours, w.active, w.access_until,
           u.email::text, (u.id is not null and (u.email_confirmed_at is not null or u.last_sign_in_at is not null)),
           exists (select 1 from public.worker_pins p where p.worker_id = w.id),
           public.pin_locked(w.id)
    from public.workers w
    left join auth.users u on u.id = w.auth_user_id
    where w.company_id = me.company_id
    order by w.active desc, w.role = 'kiosk', w.role = 'inspector', w.name;
end;
$$;

-- ---------------------------------------------------------------- company

create or replace function public.admin_update_company(p_name text, p_require_presence boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare
  me     public.workers := public.require_manager();
  before public.companies;
begin
  if coalesce(trim(p_name), '') = '' then
    raise exception 'the company needs a name';
  end if;
  select * into before from public.companies where id = me.company_id;
  update public.companies set name = trim(p_name), require_presence = p_require_presence where id = me.company_id;
  perform public.log_event('company_updated', jsonb_build_object(
    'before', jsonb_build_object('name', before.name, 'require_presence', before.require_presence),
    'after', jsonb_build_object('name', trim(p_name), 'require_presence', p_require_presence)));
end;
$$;

-- ---------------------------------------------------------------- staff records

-- Creates (p_id null) or updates a staff record in the manager's company.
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
  if p_role not in ('worker', 'manager', 'inspector', 'kiosk') then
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

-- Deactivating keeps every record (4 years) but the account stops working.
create or replace function public.admin_set_active(p_worker uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare me public.workers := public.require_manager();
begin
  if p_worker = me.id and not p_active then
    raise exception 'you cannot deactivate yourself';
  end if;
  update public.workers set active = p_active where id = p_worker and company_id = me.company_id;
  if not found then
    raise exception 'unknown worker';
  end if;
  perform public.log_event(case when p_active then 'worker_activated' else 'worker_deactivated' end,
                           jsonb_build_object('worker', p_worker));
end;
$$;

-- ---------------------------------------------------------------- PINs

-- Removes a PIN so the person creates a new one (they forgot it, or it leaked).
create or replace function public.admin_clear_pin(p_worker uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare me public.workers := public.require_manager();
begin
  if not exists (select 1 from public.workers where id = p_worker and company_id = me.company_id) then
    raise exception 'unknown worker';
  end if;
  delete from public.worker_pins where worker_id = p_worker;
  perform public.log_event('pin_cleared', jsonb_build_object('worker', p_worker));
end;
$$;

-- Lifts the 15-minute lock after too many failed PINs.
create or replace function public.admin_unlock_pin(p_worker uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare me public.workers := public.require_manager();
begin
  if not exists (select 1 from public.workers where id = p_worker and company_id = me.company_id) then
    raise exception 'unknown worker';
  end if;
  insert into public.pin_attempts (worker_id, kiosk_worker_id, ok) values (p_worker, me.id, true);
  perform public.log_event('pin_unlocked', jsonb_build_object('worker', p_worker));
end;
$$;

-- ---------------------------------------------------------------- privileges

revoke execute on all functions in schema public from public, anon, authenticated;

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
  public.set_inspector_access(uuid, integer),
  public.admin_staff(),
  public.admin_update_company(text, boolean),
  public.admin_save_worker(uuid, text, text, text, numeric),
  public.admin_set_active(uuid, boolean),
  public.admin_clear_pin(uuid),
  public.admin_unlock_pin(uuid)
to authenticated;

-- The Edge Function (service role) links a new login account to its staff
-- record and logs it. It needs nothing else.
grant usage on schema public to service_role;
grant select, update (auth_user_id) on public.workers to service_role;
grant insert on public.access_log to service_role;
grant execute on function public.current_worker() to service_role;
