-- Companies sign themselves up (migration 005). Runs last.

grant usage on schema test to anon;
grant execute on all functions in schema test to anon;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000aa01'), ('00000000-0000-0000-0000-00000000aa02'),
  ('00000000-0000-0000-0000-00000000aa03');
insert into public.signup_codes (code, note, max_uses) values ('PILOTO-ALVAROS', 'Álvaro''s', 1);
insert into public.signup_codes (code, note, expires_at) values ('CADUCADO-1', 'old', now() - interval '1 day');

-- ---------------------------------------------------------------- before signing in
set role anon;
select test.expect(public.signup_mode() = 'invite_code', 'the sign-up screen can read the mode before signing in');
select test.expect_error($$select * from public.signup_codes$$, 'permission denied', 'nobody can read the codes');
select test.expect_error($$select public.create_company('Bar', 'Yo', 'PILOTO-ALVAROS')$$, 'permission denied', 'creating a company needs an account');
reset role;

-- ---------------------------------------------------------------- invitation codes
set role authenticated;
select test.as_user('00000000-0000-0000-0000-00000000aa01');
select test.expect(public.can_create_company(), 'a new account can create its company');
select test.expect_error($$select public.create_company('Bar Nuevo', 'Blanca', 'NO-EXISTE')$$, 'invalid invitation code', 'a wrong code is refused');
select test.expect_error($$select public.create_company('Bar Nuevo', 'Blanca', 'CADUCADO-1')$$, 'invalid invitation code', 'an expired code is refused');
select test.expect_error($$select public.create_company('', 'Blanca', 'PILOTO-ALVAROS')$$, 'required', 'a company needs a name');
create temporary table newco as select public.create_company('Bar Nuevo', 'Blanca', ' piloto-alvaros ') as id;
select test.expect((public.current_worker()).role = 'manager', 'whoever creates the company is its manager');
select test.expect((select count(*) = 1 from public.workers), 'and sees only their new company: themselves');
select test.expect((select count(*) = 0 from public.punches), 'no records from other companies');
select test.expect((select count(*) = 1 from public.access_log where action = 'company_created'), 'the creation is in the access log');
select test.expect(not public.can_create_company(), 'one account, one company');
select test.expect_error($$select public.create_company('Otro bar', 'Blanca', 'PILOTO-ALVAROS')$$, 'already belongs', 'a manager cannot create a second company with the same account');

select test.as_user('00000000-0000-0000-0000-00000000aa02');
select test.expect_error($$select public.create_company('Bar Tres', 'Pepe', 'PILOTO-ALVAROS')$$, 'invalid invitation code', 'a single-use code works once');
select test.as_user('00000000-0000-0000-0000-0000000000b1');
select test.expect(not public.can_create_company(), 'existing staff are not offered to create a company');
reset role;

-- ---------------------------------------------------------------- closed and open
update public.app_settings set value = 'closed' where key = 'signup_mode';
set role authenticated;
select test.as_user('00000000-0000-0000-0000-00000000aa02');
select test.expect(not public.can_create_company(), 'closed: nobody is offered to create a company');
select test.expect_error($$select public.create_company('Bar Tres', 'Pepe', null)$$, 'closed', 'closed: creating a company is refused');
reset role;
update public.app_settings set value = 'open' where key = 'signup_mode';
set role authenticated;
select test.as_user('00000000-0000-0000-0000-00000000aa02');
select test.expect(public.create_company('Bar Tres', 'Pepe', null) is not null, 'open: no code needed');
select test.expect((select count(distinct company_id) = 1 from public.workers), 'each company stays separate');
reset role;
select test.expect_error($$update public.app_settings set value = 'maybe' where key = 'signup_mode'$$, 'signup_mode_values', 'the mode only takes known values');
update public.app_settings set value = 'invite_code' where key = 'signup_mode';
\echo ALL DATABASE TESTS PASSED
