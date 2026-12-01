-- Creates "Bar La Esquina (datos ficticios)", a company with fictitious staff and three weeks of records, so the
-- app can be tried in the real (Supabase) mode. Run it in the Supabase SQL editor of a TEST project only.
--
-- Records are normally created only by their owners, at the server's time. To backdate three weeks of shifts this
-- script turns triggers off for its own transaction (session_replication_role = replica) and seals each row exactly
-- as the triggers do: the same seq, prev_hash and hash, so the integrity check passes. Never do this with real data.
--
-- To try it as the manager "Santiago": create your account (sign up in the app and confirm the email, without
-- creating a company), then link it:
--   update public.workers set auth_user_id = (select id from auth.users where email = 'you@example.com')
--   where name = 'Santiago' and company_id = (select id from public.companies where name like 'Bar La Esquina%');

begin;
set local session_replication_role = replica;
do $$
declare
  co uuid; boss uuid; elena uuid; javier uuid; carmen uuid; pablo uuid; rep uuid; insp uuid; tablet uuid;
  today date := (now() at time zone 'Europe/Madrid')::date;
  d date; dow int; k int; jit int; seqn bigint := 0; prev text := repeat('0', 64);
  ev record; p public.punches; c public.correction_actions;
  cid uuid; target uuid;
begin
  if exists (select 1 from public.companies where name = 'Bar La Esquina (datos ficticios)') then
    raise exception 'the demo company already exists';
  end if;

  insert into public.companies (name, created_at) values ('Bar La Esquina (datos ficticios)', now() - interval '22 days') returning id into co;
  insert into public.workers (company_id, name, role, schedule, weekly_hours) values (co, 'Santiago', 'manager', 'full', 40) returning id into boss;
  insert into public.workers (company_id, name, role, schedule, weekly_hours) values (co, 'Elena Martín', 'worker', 'full', 40) returning id into elena;
  insert into public.workers (company_id, name, role, schedule, weekly_hours) values (co, 'Javier Ruiz', 'worker', 'full', 40) returning id into javier;
  insert into public.workers (company_id, name, role, schedule, weekly_hours) values (co, 'Carmen Díaz', 'worker', 'part', 20) returning id into carmen;
  insert into public.workers (company_id, name, role, schedule, weekly_hours) values (co, 'Pablo Gómez', 'worker', 'part', 24) returning id into pablo;
  insert into public.workers (company_id, name, role) values (co, 'Comité de empresa', 'representative') returning id into rep;
  insert into public.workers (company_id, name, role) values (co, 'Inspección', 'inspector') returning id into insp;
  insert into public.workers (company_id, name, role) values (co, 'Tablet del bar', 'kiosk') returning id into tablet;

  create temporary table ev (worker uuid, type text, at timestamptz, via text) on commit drop;

  for k in 0..21 loop
    d := today - (21 - k);
    dow := extract(dow from d);
    jit := ((k * 7) % 9) - 4;
    -- Santiago: Mon-Fri, split shift, from the app
    if dow between 1 and 5 then
      insert into ev values (boss, 'clock_in', (d + time '09:00' + jit * interval '1 min') at time zone 'Europe/Madrid', 'app'),
                            (boss, 'clock_out', (d + time '13:00' + jit * interval '1 min') at time zone 'Europe/Madrid', 'app'),
                            (boss, 'clock_in', (d + time '16:00') at time zone 'Europe/Madrid', 'app'),
                            (boss, 'clock_out', (d + time '20:05' - jit * interval '1 min') at time zone 'Europe/Madrid', 'app');
    end if;
    -- Elena: Mon-Fri, split shift, at the tablet
    if dow between 1 and 5 then
      insert into ev values (elena, 'clock_in', (d + time '09:58' + jit * interval '1 min') at time zone 'Europe/Madrid', 'kiosk'),
                            (elena, 'clock_out', (d + time '14:02') at time zone 'Europe/Madrid', 'kiosk'),
                            (elena, 'clock_in', (d + time '16:57' - jit * interval '1 min') at time zone 'Europe/Madrid', 'kiosk'),
                            (elena, 'clock_out', (d + time '21:03') at time zone 'Europe/Madrid', 'kiosk');
    end if;
    -- Javier: Tue-Sat, kitchen; the evening shift ends after midnight, Saturdays run long
    if dow between 2 and 6 then
      insert into ev values (javier, 'clock_in', (d + time '11:55' + jit * interval '1 min') at time zone 'Europe/Madrid', 'kiosk'),
                            (javier, 'clock_out', (d + time '16:00') at time zone 'Europe/Madrid', 'kiosk'),
                            (javier, 'clock_in', (d + time '19:58') at time zone 'Europe/Madrid', 'kiosk'),
                            (javier, 'clock_out', (d + case when dow = 6 then time '01:40' else time '00:15' end + interval '1 day' + jit * interval '1 min') at time zone 'Europe/Madrid', 'kiosk');
    end if;
    -- Carmen: Thu-Sun evenings with a short break, with the QR code on her phone
    if dow in (0, 4, 5, 6) then
      insert into ev values (carmen, 'clock_in', (d + time '19:00' + jit * interval '1 min') at time zone 'Europe/Madrid', 'qr'),
                            (carmen, 'break_start', (d + time '21:30') at time zone 'Europe/Madrid', 'qr'),
                            (carmen, 'break_end', (d + time '21:45') at time zone 'Europe/Madrid', 'qr'),
                            (carmen, 'clock_out', (d + time '23:58' + jit * interval '1 min') at time zone 'Europe/Madrid', 'qr');
    end if;
    -- Pablo: Wed-Sun, a little over his part-time hours; off sick 10 days ago
    if dow in (0, 3, 4, 5, 6) and d <> today - 10 then
      insert into ev values (pablo, 'clock_in', (d + time '12:00' + jit * interval '1 min') at time zone 'Europe/Madrid', 'kiosk'),
                            (pablo, 'clock_out', (d + case when dow = 6 then time '18:30' else time '17:05' end) at time zone 'Europe/Madrid', 'kiosk');
    end if;
  end loop;

  -- Punches up to now, sealed in order as seal_punch() does
  for ev in select * from ev where at <= now() order by at loop
    seqn := seqn + 1;
    p := row(gen_random_uuid(), co, seqn, ev.worker, ev.type, ev.at, ev.at, 'onsite', prev, null, ev.via)::public.punches;
    p.hash := public.punch_hash(p);
    insert into public.punches select p.*;
    prev := p.hash;
  end loop;

  -- Corrections, in their own ledger
  prev := repeat('0', 64);
  -- 1. Elena asks to fix a clock-out (waiting for the manager)
  select id into target from public.punches where worker_id = elena and type = 'clock_out' order by at desc offset 7 limit 1;
  c := row(gen_random_uuid(), co, 1, gen_random_uuid(), 'propose', 'amend', elena, target, 'clock_out',
           (select at - interval '45 min' from public.punches where id = target), elena,
           'Me olvidé de fichar al salir: me fui a las 20:15.', now() - interval '2 days', prev, null)::public.correction_actions;
  c.hash := public.correction_hash(c); insert into public.correction_actions select c.*; prev := c.hash;
  -- 2. The manager corrects Javier's arrival and Javier disagrees (the representatives see it)
  select id into target from public.punches where worker_id = javier and type = 'clock_in' order by at desc offset 4 limit 1;
  cid := gen_random_uuid();
  c := row(gen_random_uuid(), co, 2, cid, 'propose', 'amend', javier, target, 'clock_in',
           (select at + interval '30 min' from public.punches where id = target), boss,
           'Según la cámara de la entrada llegaste a las 12:25.', now() - interval '30 hours', prev, null)::public.correction_actions;
  c.hash := public.correction_hash(c); insert into public.correction_actions select c.*; prev := c.hash;
  c := row(gen_random_uuid(), co, 3, cid, 'reject', null, javier, null, null, null, javier,
           'Llegué a las 12:00: estaba descargando el pedido por la puerta de atrás.', now() - interval '26 hours', prev, null)::public.correction_actions;
  c.hash := public.correction_hash(c); insert into public.correction_actions select c.*; prev := c.hash;
  insert into public.access_log (company_id, worker_id, action, detail, at)
    values (co, javier, 'dispute_to_representatives', jsonb_build_object('correction', cid, 'worker', javier, 'representatives', 1), now() - interval '26 hours');
  -- 3. Pablo adds a break he forgot to clock; the manager accepts
  select id into target from public.punches where worker_id = pablo and type = 'clock_in' order by at desc offset 2 limit 1;
  cid := gen_random_uuid();
  c := row(gen_random_uuid(), co, 4, cid, 'propose', 'add', pablo, null, 'break_start',
           (select at + interval '3 hours' from public.punches where id = target), pablo,
           'Hice la pausa de la comida y se me pasó ficharla.', now() - interval '5 days', prev, null)::public.correction_actions;
  c.hash := public.correction_hash(c); insert into public.correction_actions select c.*; prev := c.hash;
  c := row(gen_random_uuid(), co, 5, cid, 'accept', null, pablo, null, null, null, boss,
           'De acuerdo.', now() - interval '4 days', prev, null)::public.correction_actions;
  c.hash := public.correction_hash(c); insert into public.correction_actions select c.*;

  insert into public.absences (company_id, worker_id, kind, from_date, to_date, note, by_worker, recorded_at) values
    (co, pablo, 'sick_leave', today - 10, today - 10, 'Baja de un día', boss, now() - interval '10 days'),
    (co, carmen, 'vacation', today + 6, today + 12, 'Vacaciones de diciembre', boss, now() - interval '3 days'),
    (co, elena, 'holiday', today + 7, today + 7, 'Festivo: Inmaculada Concepción', boss, now() - interval '3 days');
  insert into public.access_log (company_id, worker_id, action, detail, at)
    values (co, boss, 'company_created', '{"mode":"demo"}', now() - interval '22 days');
end $$;
commit;
