-- punchclock · migration 006: fixes from the pre-pilot review (2026-12-02)
--
--   * Corrections: a correction id can be proposed only once, and only for a worker of the proposer's
--     company; answers look up the proposal within the caller's company. Before, a second "propose"
--     with an existing id let either party apply their own proposal without the other's consent.
--   * Punches: the sequence check runs after the company lock (two taps at once made two clock-ins),
--     and an open shift older than 16 hours no longer blocks the next clock-in (the app already
--     treats it as a forgotten clock-out). worker_state, used by the tablet, follows the same rule.
--   * PIN: besides 5 failures in 15 minutes, 10 failures since the last success lock the PIN until a
--     manager unlocks it (stops a slow brute force with a stolen tablet session).
--   * Indexes for the foreign keys the advisor flagged, for 4 years of records.

-- ---------------------------------------------------------------- corrections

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
    if not exists (select 1 from public.workers where id = new.worker_id and company_id = me.company_id) then
      raise exception 'workers can only correct their own records';
    end if;
    if exists (select 1 from public.correction_actions where correction_id = new.correction_id) then
      raise exception 'this correction already exists';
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
      where correction_id = new.correction_id and action = 'propose' and company_id = me.company_id;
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

-- ---------------------------------------------------------------- punches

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
  open_since timestamptz;
  stale     boolean;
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

  -- Lock first, then read the worker's last punch: two taps at once can't both pass the sequence check.
  perform pg_advisory_xact_lock(hashtext('punches:' || me.company_id::text));
  select type into last_type from public.punches
    where worker_id = me.id order by at desc, seq desc limit 1;
  select max(at) into open_since from public.punches where worker_id = me.id and type = 'clock_in';
  -- An open shift started more than 16 hours ago is a forgotten clock-out (STALE_OPEN_SHIFT in
  -- js/timesheet.js): the app shows the worker as out and offers a clock-in, so the server accepts it.
  stale := last_type is not null and last_type <> 'clock_out'
           and open_since is not null and open_since < now() - interval '16 hours';
  if not (
       ((coalesce(last_type, 'clock_out') = 'clock_out' or stale) and new.type = 'clock_in')
    or (not stale and last_type in ('clock_in', 'break_end') and new.type in ('break_start', 'clock_out'))
    or (not stale and last_type = 'break_start' and new.type = 'break_end')
  ) then
    raise exception 'punch % is not allowed after %', new.type, coalesce(last_type, 'nothing');
  end if;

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

-- Worker state from their latest punch: 'out', 'working' or 'break'. An open shift older than
-- 16 hours counts as out, as in seal_punch and js/timesheet.js.
create or replace function public.worker_state(p_worker uuid)
returns jsonb language sql stable security definer set search_path = public
as $$
  with last as (
    select type, at from public.punches where worker_id = p_worker order by at desc, seq desc limit 1
  ), opened as (
    select max(at) as since from public.punches where worker_id = p_worker and type = 'clock_in'
  )
  select case
    when l.type is null or l.type = 'clock_out' then jsonb_build_object('state', 'out')
    when o.since < now() - interval '16 hours' then jsonb_build_object('state', 'out')
    when l.type = 'break_start' then jsonb_build_object('state', 'break', 'since', l.at)
    else jsonb_build_object('state', 'working', 'since', o.since)
  end
  from (select null) as one
  left join last l on true
  left join opened o on true
$$;

-- ---------------------------------------------------------------- PIN lock

-- A successful PIN (or a manager's unlock) resets the count of failures.
create or replace function public.pin_locked(p_worker uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  with since_ok as (
    select coalesce((select max(at) from public.pin_attempts where worker_id = p_worker and ok), '-infinity') as at
  )
  select count(a.at) filter (where a.at > greatest(now() - interval '15 minutes', s.at)) >= 5
      or count(a.at) >= 10
  from since_ok s
  left join public.pin_attempts a on a.worker_id = p_worker and not a.ok and a.at > s.at
$$;

-- ---------------------------------------------------------------- indexes

create unique index if not exists correction_actions_one_proposal
  on public.correction_actions (correction_id) where action = 'propose';
create index if not exists correction_actions_worker_id_idx on public.correction_actions (worker_id);
create index if not exists correction_actions_target_punch_id_idx on public.correction_actions (target_punch_id);
create index if not exists workers_company_id_idx on public.workers (company_id);
create index if not exists absences_company_id_idx on public.absences (company_id);
create index if not exists summary_receipts_company_id_idx on public.summary_receipts (company_id);
create index if not exists access_log_worker_id_idx on public.access_log (worker_id);
