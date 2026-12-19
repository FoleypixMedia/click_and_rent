-- Profiles: application-side user data, one row per auth user.
--
-- The auth user is the source of truth for identity (email, password). This
-- table holds what the product needs: display name, phone, and role.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Application profile for each auth user. Role mirrors auth.users.raw_app_meta_data.role.';

-- Keep updated_at honest without relying on callers.
create function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row
  execute function public.touch_updated_at();

-- Every new auth user gets a profile, whether they signed up themselves or an
-- admin created them. full_name is required, so fall back to the email local
-- part, then a neutral label. A role supplied by an admin (app_metadata) is
-- honoured rather than reset.
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'New user'
    ),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    case
      when new.raw_app_meta_data ->> 'role' = 'admin' then 'admin'
      else 'customer'
    end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();

-- Users created before this migration need a profile too.
insert into public.profiles (id, full_name, phone, role)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'New user'
  ),
  nullif(u.raw_user_meta_data ->> 'phone', ''),
  case when u.raw_app_meta_data ->> 'role' = 'admin' then 'admin' else 'customer' end
from auth.users u
on conflict (id) do nothing;

-- Mirror the role into app_metadata so JWTs can read it. Never use
-- user_metadata for authorization: users can edit it themselves.
create function public.sync_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    update auth.users
       set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
             || jsonb_build_object('role', new.role)
     where id = new.id;
  end if;

  return new;
end;
$$;

create trigger profiles_sync_role
  after update of role on public.profiles
  for each row
  execute function public.sync_profile_role();

-- The reverse direction: a role set through the Admin API (app_metadata) must
-- not leave profiles.role stale, or RLS and row data disagree.
create function public.sync_app_metadata_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_role text := new.raw_app_meta_data ->> 'role';
begin
  if next_role in ('customer', 'admin')
     and next_role is distinct from old.raw_app_meta_data ->> 'role' then
    update public.profiles
       set role = next_role
     where id = new.id
       and role is distinct from next_role;
  end if;

  return new;
end;
$$;

create trigger on_auth_user_role_updated
  after update of raw_app_meta_data on auth.users
  for each row
  execute function public.sync_app_metadata_role();

-- RLS helpers ----------------------------------------------------------------

-- Single source of truth for "is the caller an admin". Reads the profile, not
-- the JWT, so a promotion or demotion takes effect immediately. SECURITY
-- DEFINER avoids recursing into the profiles policies.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.profiles
     where id = (select auth.uid())
       and role = 'admin'
  );
$$;

-- Triggers do not need EXECUTE, and the definer functions must not be callable
-- over the API.
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
revoke execute on function public.sync_profile_role() from public, anon, authenticated;
revoke execute on function public.sync_app_metadata_role() from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Row Level Security ---------------------------------------------------------

alter table public.profiles enable row level security;

-- Signed-in users read their own profile; admins read every profile.
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_admin
  on public.profiles
  for select
  to authenticated
  using ((select public.is_admin()));

-- Owners edit their own profile; admins edit any profile.
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_update_admin
  on public.profiles
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- No insert or delete policies: profiles are created by the trigger above and
-- removed by the auth.users cascade. Service-role code bypasses RLS.

-- Privileges -----------------------------------------------------------------

-- RLS decides which rows; grants decide which columns. Grants are explicit
-- because migrations do not inherit Supabase's default privileges reliably.
--
-- `anon` gets nothing at all: profiles are never public.
revoke all on public.profiles from anon;

-- Signed-in users may read, and may update only the columns a profile owns.
-- `role` is deliberately absent: a customer must not promote themselves.
revoke insert, delete, update on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Server-only code bypasses RLS and owns role changes and profile lifecycle.
grant all on public.profiles to service_role;
