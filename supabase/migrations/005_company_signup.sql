-- punchclock: companies sign themselves up.
--
-- Anyone can create a login account (Supabase Auth, with email confirmation
-- and a captcha), but an account on its own sees nothing: it needs a staff
-- record. This migration lets a new account create ONE company and become
-- its manager. Staff never join a company by themselves: the manager invites
-- them, as before (draft royal decree art. 4.e: the record is not accessible
-- to anyone who does not have to use it).
--
-- How open the sign-up is lives in the database, so changing it needs no
-- code change:
--   closed       nobody can create a company (only by hand, as before)
--   invite_code  a code handed out by the operator is required (the pilot)
--   open         anyone can create a company
--
--   update public.app_settings set value = 'open' where key = 'signup_mode';

-- ---------------------------------------------------------------- settings

create table public.app_settings (
  key   text primary key,
  value text not null
);
alter table public.app_settings enable row level security;
insert into public.app_settings (key, value) values ('signup_mode', 'invite_code');
alter table public.app_settings add constraint signup_mode_values
  check (key <> 'signup_mode' or value in ('closed', 'invite_code', 'open'));

-- Codes handed out by the operator. Stored as given; only the database reads them.
create table public.signup_codes (
  code       text primary key check (length(code) >= 6 and code = upper(code)),
  note       text,
  max_uses   integer not null default 1 check (max_uses > 0),
  used       integer not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.signup_codes enable row level security;

-- Who created which company, for the operator's records.
alter table public.companies add column created_by uuid references auth.users (id);
alter table public.companies add column created_at timestamptz not null default now();

-- ---------------------------------------------------------------- what the sign-up screen needs

-- Readable before signing in, so the screen knows whether to ask for a code.
create or replace function public.signup_mode()
returns text language sql stable security definer set search_path = public
as $$
  select coalesce((select value from public.app_settings where key = 'signup_mode'), 'closed')
$$;

-- True when the signed-in account has no staff record anywhere yet, i.e. it
-- has just signed up and can create its company.
create or replace function public.can_create_company()
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null
     and not exists (select 1 from public.workers where auth_user_id = auth.uid())
     and public.signup_mode() <> 'closed'
$$;

-- ---------------------------------------------------------------- create a company

create or replace function public.create_company(p_company text, p_owner text, p_code text default null)
returns uuid language plpgsql volatile security definer set search_path = public
as $$
declare
  mode      text := public.signup_mode();
  invite    public.signup_codes;
  company   uuid;
  owner     uuid;
begin
  if auth.uid() is null then
    raise exception 'sign in first';
  end if;
  if exists (select 1 from public.workers where auth_user_id = auth.uid()) then
    raise exception 'this account already belongs to a company';
  end if;
  if coalesce(trim(p_company), '') = '' or coalesce(trim(p_owner), '') = '' then
    raise exception 'a company name and your name are required';
  end if;
  if length(trim(p_company)) > 120 or length(trim(p_owner)) > 80 then
    raise exception 'name too long';
  end if;

  if mode = 'closed' then
    raise exception 'sign-up is closed';
  elsif mode = 'invite_code' then
    select * into invite from public.signup_codes
      where code = upper(trim(coalesce(p_code, ''))) for update;
    if invite.code is null or invite.used >= invite.max_uses
       or (invite.expires_at is not null and invite.expires_at < now()) then
      raise exception 'invalid invitation code';
    end if;
    update public.signup_codes set used = used + 1 where code = invite.code;
  end if;

  insert into public.companies (name, created_by) values (trim(p_company), auth.uid())
    returning id into company;
  insert into public.workers (company_id, auth_user_id, name, role, schedule, weekly_hours)
    values (company, auth.uid(), trim(p_owner), 'manager', 'full', 40)
    returning id into owner;
  insert into public.access_log (company_id, worker_id, action, detail)
    values (company, owner, 'company_created',
            jsonb_build_object('mode', mode, 'code', case when mode = 'invite_code' then invite.code end));
  return company;
end;
$$;

-- ---------------------------------------------------------------- privileges

revoke all on public.app_settings, public.signup_codes from anon, authenticated;
revoke execute on function public.signup_mode(), public.can_create_company(), public.create_company(text, text, text)
  from public, anon, authenticated;
grant execute on function public.signup_mode() to anon, authenticated;
grant execute on function public.can_create_company(), public.create_company(text, text, text) to authenticated;
