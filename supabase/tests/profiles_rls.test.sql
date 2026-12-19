-- Access rules for public.profiles.
--
-- Runs with `npm run test:db`, which needs TEST_DATABASE_URL (see
-- .env.test.example). The runner wraps every file in its own transaction and
-- rolls it back, so a suite cannot commit fixtures even if it forgets to.
--
-- Each check raises with a readable message, so a failure points at the rule
-- that broke.

-- Fixtures -------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values
  (
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'owner@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Owner One","phone":"09170000001"}'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'other@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Other Two"}'
  ),
  (
    '33333333-3333-3333-3333-333333333333',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Admin Three"}'
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'fallback@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{}', '{}'
  ),
  -- Created by an admin with the role already in app_metadata. The trigger must
  -- not clobber it back to customer.
  (
    '55555555-5555-5555-5555-555555555555',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'premade-admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"admin"}', '{"full_name":"Seeded Admin"}'
  );

-- Promotion happens through the profile, which must mirror into app_metadata.
update public.profiles
   set role = 'admin'
 where id = '33333333-3333-3333-3333-333333333333';

-- Trigger behaviour ----------------------------------------------------------

do $$
declare
  actual bigint;
begin
  select count(*) into actual from public.profiles;
  if actual <> 5 then
    raise exception 'a profile is created for every auth user (expected 5, got %)', actual;
  end if;
end $$;

do $$
declare
  actual text;
begin
  select full_name into actual from public.profiles
   where id = '11111111-1111-1111-1111-111111111111';
  if actual is distinct from 'Owner One' then
    raise exception 'full_name comes from user metadata (got %)', actual;
  end if;
end $$;

do $$
declare
  actual text;
begin
  select full_name into actual from public.profiles
   where id = '44444444-4444-4444-4444-444444444444';
  if actual is distinct from 'fallback' then
    raise exception 'full_name falls back to the email local part (got %)', actual;
  end if;
end $$;

do $$
declare
  actual text;
begin
  select raw_app_meta_data ->> 'role' into actual from auth.users
   where id = '11111111-1111-1111-1111-111111111111';
  if actual is distinct from 'customer' then
    raise exception 'a new profile defaults to customer in app_metadata (got %)', actual;
  end if;
end $$;

do $$
declare
  actual text;
begin
  select role into actual from public.profiles
   where id = '55555555-5555-5555-5555-555555555555';
  if actual is distinct from 'admin' then
    raise exception 'an admin-created user keeps the supplied admin role (got %)', actual;
  end if;
end $$;

do $$
declare
  actual text;
begin
  select raw_app_meta_data ->> 'role' into actual from auth.users
   where id = '33333333-3333-3333-3333-333333333333';
  if actual is distinct from 'admin' then
    raise exception 'changing the profile role mirrors into app_metadata (got %)', actual;
  end if;
end $$;

-- Role set through app_metadata (Admin API) must flow back into profiles.
update auth.users
   set raw_app_meta_data = '{"role":"customer"}'
 where id = '55555555-5555-5555-5555-555555555555';

do $$
declare
  actual text;
begin
  select role into actual from public.profiles
   where id = '55555555-5555-5555-5555-555555555555';
  if actual is distinct from 'customer' then
    raise exception 'an app_metadata role change syncs into the profile (got %)', actual;
  end if;
end $$;

-- Owner (customer) -----------------------------------------------------------

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  actual bigint;
begin
  select count(*) into actual from public.profiles;
  if actual <> 1 then
    raise exception 'an owner sees exactly one profile (got %)', actual;
  end if;
end $$;

do $$
declare
  actual bigint;
begin
  select count(*) into actual from public.profiles
   where id = '22222222-2222-2222-2222-222222222222';
  if actual <> 0 then
    raise exception 'a customer cannot read another customer profile (got % rows)', actual;
  end if;
end $$;

do $$
declare
  affected bigint;
begin
  update public.profiles
     set full_name = 'Hacked'
   where id = '22222222-2222-2222-2222-222222222222';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'a customer cannot update another profile (updated % rows)', affected;
  end if;
end $$;

update public.profiles
   set full_name = 'Owner Renamed'
 where id = '11111111-1111-1111-1111-111111111111';

do $$
declare
  actual text;
begin
  select full_name into actual from public.profiles
   where id = '11111111-1111-1111-1111-111111111111';
  if actual is distinct from 'Owner Renamed' then
    raise exception 'an owner can update their own profile (got %)', actual;
  end if;
end $$;

do $$
begin
  begin
    update public.profiles set role = 'admin'
     where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'a customer cannot promote themselves to admin';
  exception
    when insufficient_privilege then null;
  end;
end $$;

do $$
begin
  begin
    insert into public.profiles (id, full_name)
    values ('66666666-6666-6666-6666-666666666666', 'Sneaky');
    raise exception 'a customer cannot insert a profile';
  exception
    when insufficient_privilege then null;
  end;
end $$;

do $$
begin
  begin
    delete from public.profiles
     where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'a customer cannot delete a profile';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- Admin ----------------------------------------------------------------------

select set_config(
  'request.jwt.claims',
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"role":"admin"}}',
  true
);

do $$
declare
  actual bigint;
begin
  select count(*) into actual from public.profiles;
  if actual <> 5 then
    raise exception 'an admin sees every profile (got %)', actual;
  end if;
end $$;

update public.profiles
   set full_name = 'Other Renamed'
 where id = '22222222-2222-2222-2222-222222222222';

do $$
declare
  actual text;
begin
  select full_name into actual from public.profiles
   where id = '22222222-2222-2222-2222-222222222222';
  if actual is distinct from 'Other Renamed' then
    raise exception 'an admin can update another profile (got %)', actual;
  end if;
end $$;

do $$
begin
  begin
    update public.profiles set role = 'customer'
     where id = '22222222-2222-2222-2222-222222222222';
    raise exception 'role changes are reserved for service-role code';
  exception
    when insufficient_privilege then null;
  end;
end $$;

do $$
begin
  begin
    delete from public.profiles
     where id = '22222222-2222-2222-2222-222222222222';
    raise exception 'an admin cannot delete a profile from the API';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- Anonymous ------------------------------------------------------------------

reset role;
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
begin
  begin
    perform count(*) from public.profiles;
    raise exception 'anonymous visitors cannot read profiles';
  exception
    when insufficient_privilege then null;
  end;
end $$;

do $$
begin
  begin
    update public.profiles set full_name = 'Anon'
     where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'anonymous visitors cannot update profiles';
  exception
    when insufficient_privilege then null;
  end;
end $$;

do $$
begin
  begin
    delete from public.profiles
     where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'anonymous visitors cannot delete profiles';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- Service role ---------------------------------------------------------------

reset role;
set local role service_role;

update public.profiles
   set role = 'admin'
 where id = '22222222-2222-2222-2222-222222222222';

do $$
declare
  actual text;
begin
  select role into actual from public.profiles
   where id = '22222222-2222-2222-2222-222222222222';
  if actual is distinct from 'admin' then
    raise exception 'service role can change a role (got %)', actual;
  end if;
end $$;

delete from public.profiles
 where id = '55555555-5555-5555-5555-555555555555';

do $$
declare
  actual bigint;
begin
  select count(*) into actual from public.profiles;
  if actual <> 4 then
    raise exception 'service role can delete a profile (got %)', actual;
  end if;
end $$;
