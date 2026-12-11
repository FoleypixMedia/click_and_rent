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
-- part when metadata is missing.
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();

-- Mirror the role into app_metadata so JWTs and RLS can read it. Never use
-- user_metadata for authorization: users can edit it themselves.
create function public.sync_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.role is distinct from old.role then
    update auth.users
       set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
             || jsonb_build_object('role', new.role)
     where id = new.id;
  end if;

  return new;
end;
$$;

create trigger profiles_sync_role
  after insert or update of role on public.profiles
  for each row
  execute function public.sync_profile_role();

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
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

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
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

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
