-- punchclock · migration 007: punches the bar tablet keeps without network (phase P04)
--
-- Without network the tablet can't check a PIN, so it keeps the person, the kind of punch and the tablet's
-- time, never the PIN. When the network is back it sends each one with kiosk_offline_punch(): the database
-- records it as that person's own correction proposal ("add a missing punch", technical incident), which a
-- manager must accept, as with the phone's offline queue. Nothing reaches the punches ledger directly.
-- The proposal's id comes from the tablet, so sending the same item twice stores it once.

-- ---------------------------------------------------------------- corrections, now also from the tablet

create or replace function public.seal_correction_action()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  caller   public.workers := public.current_worker();
  me       public.workers;
  via_flag text := nullif(current_setting('punchclock.via', true), '');
  acting   uuid := nullif(current_setting('punchclock.acting_worker', true), '')::uuid;
  proposal public.correction_actions;
  status   text;
  last_row public.correction_actions;
begin
  -- kiosk_offline_punch() sends, as the worker, the punches the tablet kept without network.
  if via_flag = 'kiosk_offline' then
    if caller.role <> 'kiosk' or acting is null then
      raise exception 'only the bar tablet can send its offline punches';
    end if;
    select * into me from public.workers
      where id = acting and company_id = caller.company_id and active and role in ('worker', 'manager');
  else
    me := caller;
  end if;
  if me.id is null or me.role in ('inspector', 'kiosk') then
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

-- ---------------------------------------------------------------- the tablet's offline punches

create or replace function public.kiosk_offline_punch(p_ref uuid, p_worker uuid, p_type text, p_at timestamptz, p_note text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  kiosk  public.workers := public.current_worker();
  target public.workers;
  at_    timestamptz := least(p_at, now());
begin
  if kiosk.id is null or kiosk.role <> 'kiosk' then
    raise exception 'only the bar tablet can do this';
  end if;
  if p_ref is null or p_type not in ('clock_in', 'break_start', 'break_end', 'clock_out') then
    raise exception 'invalid offline punch';
  end if;
  if p_at is null or p_at < now() - interval '7 days' or p_at > now() + interval '10 minutes' then
    raise exception 'the tablet''s time is out of range';
  end if;
  if coalesce(trim(p_note), '') = '' or length(p_note) > 300 then
    raise exception 'a reason of up to 300 characters is required';
  end if;
  select * into target from public.workers
    where id = p_worker and company_id = kiosk.company_id and active and role in ('worker', 'manager');
  if target.id is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_worker');
  end if;
  if exists (select 1 from public.correction_actions where correction_id = p_ref) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  perform set_config('punchclock.via', 'kiosk_offline', true);
  perform set_config('punchclock.acting_worker', p_worker::text, true);
  insert into public.correction_actions (correction_id, action, kind, worker_id, punch_type, at, by_worker, note)
    values (p_ref, 'propose', 'add', p_worker, p_type, at_, p_worker, p_note);
  perform set_config('punchclock.via', '', true);
  perform set_config('punchclock.acting_worker', '', true);
  perform public.log_event('kiosk_offline_punch', jsonb_build_object('worker', p_worker, 'type', p_type, 'at', at_));
  return jsonb_build_object('ok', true, 'name', target.name);
end;
$$;

revoke execute on function public.kiosk_offline_punch(uuid, uuid, text, timestamptz, text) from public, anon;
grant execute on function public.kiosk_offline_punch(uuid, uuid, text, timestamptz, text) to authenticated;
