-- Rental bookings and the booking history read model.
--
-- A rental booking records one Customer's order of equipment models for
-- inclusive rental windows (Asia/Manila calendar days). Rental items snapshot
-- the equipment name and daily rate at booking time so later equipment edits,
-- archival, or hard deletion never rewrite history; line and booking totals
-- are derived from those snapshots by the application.
--
-- Payment status is stored at booking level until the payments module lands.
-- Booking submission and reservation holds belong to Scrum 31; this migration
-- only establishes the records the customer history/detail view reads.

-- Tables ---------------------------------------------------------------------

create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique
    check (reference ~ '^CR-[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in (
      'pending', 'confirmed', 'ongoing', 'completed', 'cancelled', 'expired'
    )),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'pending', 'paid', 'refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rentals is
  'A Customer rental booking: unique reference, lifecycle status, and booking-level payment status.';

comment on column public.rentals.reference is
  'Unique, immutable, human-readable booking reference (CR-XXXX-XXXX).';

comment on column public.rentals.payment_status is
  'Booking-level payment state until the payments ledger exists.';

create table public.rental_items (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals (id) on delete cascade,
  equipment_id uuid references public.equipment (id) on delete set null,
  equipment_name text not null
    check (char_length(btrim(equipment_name)) > 0),
  price_per_day numeric(12,2) not null check (price_per_day >= 0),
  quantity integer not null check (quantity between 1 and 99),
  start_date date not null,
  end_date date not null,
  check (end_date >= start_date)
);

comment on table public.rental_items is
  'Immutable snapshot of one equipment line in a rental booking.';

comment on column public.rental_items.equipment_id is
  'Current equipment record when it still exists; null after hard deletion (snapshot fields survive).';

comment on column public.rental_items.start_date is
  'Inclusive first rental day, Asia/Manila civil date.';

comment on column public.rental_items.end_date is
  'Inclusive last rental day, Asia/Manila civil date.';

create index rentals_customer_id_created_at_idx
  on public.rentals (customer_id, created_at desc);

create index rental_items_rental_id_idx
  on public.rental_items (rental_id);

-- Keep updated_at honest.
create trigger rentals_touch_updated_at
  before update on public.rentals
  for each row
  execute function public.touch_updated_at();

-- Reference generation --------------------------------------------------------

-- References are random and non-sequential; the unique constraint is the
-- final backstop and the loop avoids the common collision case.
create function public.generate_rental_reference()
returns text
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_hex text;
  v_reference text;
begin
  loop
    v_hex := replace(gen_random_uuid()::text, '-', '');
    v_reference := 'CR-'
      || upper(substr(v_hex, 1, 4))
      || '-'
      || upper(substr(v_hex, 5, 4));
    exit when not exists (
      select 1
        from public.rentals r
       where r.reference = v_reference
    );
  end loop;

  return v_reference;
end;
$$;

alter table public.rentals
  alter column reference set default public.generate_rental_reference();

-- Immutability ----------------------------------------------------------------

-- The reference and owner identify the booking for its whole life.
create function public.prevent_rental_identity_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.reference is distinct from old.reference then
    raise exception 'Booking reference cannot be changed.';
  end if;
  if new.customer_id is distinct from old.customer_id then
    raise exception 'Booking owner cannot be changed.';
  end if;
  return new;
end;
$$;

create trigger rentals_identity_immutable
  before update on public.rentals
  for each row
  execute function public.prevent_rental_identity_change();

-- Rental items are price/name/date snapshots; edits would rewrite history.
-- The only permitted mutation is the FK housekeeping update that clears
-- equipment_id when the referenced equipment row is hard-deleted.
create function public.prevent_rental_item_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.rental_id is distinct from old.rental_id
     or new.equipment_name is distinct from old.equipment_name
     or new.price_per_day is distinct from old.price_per_day
     or new.quantity is distinct from old.quantity
     or new.start_date is distinct from old.start_date
     or new.end_date is distinct from old.end_date
     or (
       new.equipment_id is distinct from old.equipment_id
       and not (old.equipment_id is not null and new.equipment_id is null)
     ) then
    raise exception 'Rental items are immutable snapshots.';
  end if;

  return new;
end;
$$;

create trigger rental_items_immutable
  before update on public.rental_items
  for each row
  execute function public.prevent_rental_item_change();

-- Trigger functions and the generator are not callable over the API.
revoke all on function public.generate_rental_reference()
  from public, anon, authenticated;
grant execute on function public.generate_rental_reference() to service_role;

revoke all on function public.prevent_rental_identity_change()
  from public, anon, authenticated;
revoke all on function public.prevent_rental_item_change()
  from public, anon, authenticated;

-- Row Level Security ----------------------------------------------------------

alter table public.rentals enable row level security;
alter table public.rental_items enable row level security;

-- Customers read only their own bookings and their items.
create policy rentals_select_own
  on public.rentals
  for select
  to authenticated
  using (customer_id = (select auth.uid()));

create policy rental_items_select_own
  on public.rental_items
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.rentals r
       where r.id = rental_items.rental_id
         and r.customer_id = (select auth.uid())
    )
  );

-- Admins may read every booking read-only for the future admin workspace.
create policy rentals_select_admin
  on public.rentals
  for select
  to authenticated
  using ((select public.is_admin()));

create policy rental_items_select_admin
  on public.rental_items
  for select
  to authenticated
  using ((select public.is_admin()));

-- No insert/update/delete policies: booking writes are service-role only.

-- Privileges ------------------------------------------------------------------

revoke all on public.rentals from public, anon, authenticated;
revoke all on public.rental_items from public, anon, authenticated;

grant select on public.rentals to authenticated;
grant select on public.rental_items to authenticated;

grant all on public.rentals to service_role;
grant all on public.rental_items to service_role;
