-- Equipment reservations: claim one physical unit for a half-open time window
-- [reserved_from, reserved_to), owned by a rental or service booking.
--
-- Active reservations (`held`, `confirmed`, `out`) for the same unit may not
-- overlap; a GiST exclusion constraint enforces that in the database, so two
-- concurrent holds can never double-book a unit. Adjacent windows such as
-- [Mon 09:00, Wed 09:00) and [Wed 09:00, Fri 09:00) are allowed.
--
-- Holds expire lazily. Availability ignores a `held` row once its
-- `hold_expires_at` has passed, and `hold_equipment_units` marks stale holds
-- for the target model as `expired` before allocating units so the exclusion
-- index frees them.

create extension if not exists btree_gist with schema extensions;

create table public.equipment_reservations (
  id uuid primary key default gen_random_uuid(),
  equipment_unit_id uuid not null
    references public.equipment_units (id) on delete restrict,
  source_type text not null
    check (source_type in ('rental', 'service_booking')),
  source_id uuid not null,
  reserved_from timestamptz not null,
  reserved_to timestamptz not null,
  status text not null default 'held'
    check (status in ('held', 'confirmed', 'out', 'released', 'cancelled', 'expired')),
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint equipment_reservations_window_check
    check (reserved_to > reserved_from),
  constraint equipment_reservations_hold_expiry_check
    check (
      (status = 'held' and hold_expires_at is not null)
      or (status <> 'held' and hold_expires_at is null)
    ),
  constraint equipment_reservations_no_overlap
    exclude using gist (
      equipment_unit_id with =,
      tstzrange(reserved_from, reserved_to, '[)') with &&
    )
    where (status in ('held', 'confirmed', 'out'))
);

comment on table public.equipment_reservations is
  'One physical equipment unit claimed for [reserved_from, reserved_to). Active rows (held/confirmed/out) for the same unit cannot overlap.';
comment on column public.equipment_reservations.source_type is
  'Owning booking kind: rental or service_booking. source_id is a logical reference until those booking tables exist.';
comment on column public.equipment_reservations.status is
  'held (temporary claim until hold_expires_at), confirmed, out, or terminal released/cancelled/expired. Only held/confirmed/out block availability.';
comment on column public.equipment_reservations.hold_expires_at is
  'Required for held reservations; null for every other status. Expired holds are ignored by availability and cleaned up lazily.';

-- One booking should not hold the same active unit more than once (across
-- windows), while still allowing a unit to be reserved by the same booking
-- again after a terminal release/cancellation/expiry.
create unique index equipment_reservations_source_unit_active_key
  on public.equipment_reservations (source_type, source_id, equipment_unit_id)
  where status in ('held', 'confirmed', 'out');

create index equipment_reservations_source_idx
  on public.equipment_reservations (source_type, source_id);

create index equipment_reservations_hold_expiry_idx
  on public.equipment_reservations (hold_expires_at)
  where status = 'held';

create trigger equipment_reservations_touch_updated_at
  before update on public.equipment_reservations
  for each row
  execute function public.touch_updated_at();

-- RPC entrypoints -------------------------------------------------------------

-- Customer-safe aggregate availability for a date window. Exposes status
-- counts only, never serial numbers or other customers' reservations.
create function public.equipment_availability(
  p_equipment_id uuid,
  p_reserved_from timestamptz,
  p_reserved_to timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_equipment_id is null then
    raise exception 'Equipment is required.';
  end if;
  if p_reserved_from is null or p_reserved_to is null then
    raise exception 'Reservation start and end are required.';
  end if;
  if p_reserved_to <= p_reserved_from then
    raise exception 'Reservation end must be after start.';
  end if;

  return (
    select jsonb_build_object(
      'available', count(*) filter (
        where u.status = 'available'
          and not exists (
            select 1
              from public.equipment_reservations r
             where r.equipment_unit_id = u.id
               and r.status in ('held', 'confirmed', 'out')
               and (r.status <> 'held' or r.hold_expires_at > now())
               and tstzrange(r.reserved_from, r.reserved_to, '[)')
                   && tstzrange(p_reserved_from, p_reserved_to, '[)')
          )
      ),
      'total', count(*)
    )
    from public.equipment_units u
    where u.equipment_id = p_equipment_id
  );
end;
$$;

comment on function public.equipment_availability(uuid, timestamptz, timestamptz) is
  'Aggregate { available, total } unit counts for a half-open time window, excluding active held/confirmed/out reservations.';

-- Allocate N specific available units for a model and place them on hold.
-- Locks candidate unit rows (skip locked) and lets the exclusion constraint
-- backstop concurrent inserts.
create function public.hold_equipment_units(
  p_equipment_id uuid,
  p_quantity integer,
  p_reserved_from timestamptz,
  p_reserved_to timestamptz,
  p_hold_expires_at timestamptz,
  p_source_type text,
  p_source_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unit_ids uuid[];
  v_unit_id uuid;
  v_available integer;
  v_reservation public.equipment_reservations;
  v_result jsonb := '[]'::jsonb;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least 1.';
  end if;
  if p_reserved_from is null or p_reserved_to is null then
    raise exception 'Reservation start and end are required.';
  end if;
  if p_reserved_to <= p_reserved_from then
    raise exception 'Reservation end must be after start.';
  end if;
  if p_hold_expires_at is null or p_hold_expires_at <= now() then
    raise exception 'Hold expiry must be in the future.';
  end if;
  if p_source_type is null or p_source_type not in ('rental', 'service_booking') then
    raise exception 'Source type must be rental or service_booking.';
  end if;
  if p_source_id is null then
    raise exception 'Source id is required.';
  end if;

  if not exists (
    select 1
      from public.equipment e
     where e.id = p_equipment_id
       and not e.archived
  ) then
    raise exception 'Equipment not found or archived.';
  end if;

  -- Release lapsed holds for this model so their units are allocatable and
  -- leave the active exclusion index.
  update public.equipment_reservations r
     set status = 'expired',
         hold_expires_at = null
    from public.equipment_units u
   where r.equipment_unit_id = u.id
     and u.equipment_id = p_equipment_id
     and r.status = 'held'
     and r.hold_expires_at <= now();

  select array_agg(c.id order by c.id)
    into v_unit_ids
    from (
      select u.id
        from public.equipment_units u
       where u.equipment_id = p_equipment_id
         and u.status = 'available'
         and not exists (
           select 1
             from public.equipment_reservations r
            where r.equipment_unit_id = u.id
              and r.status in ('held', 'confirmed', 'out')
              and (r.status <> 'held' or r.hold_expires_at > now())
              and tstzrange(r.reserved_from, r.reserved_to, '[)')
                  && tstzrange(p_reserved_from, p_reserved_to, '[)')
         )
       order by u.id
       limit p_quantity
       for update of u skip locked
    ) c;

  v_available := coalesce(array_length(v_unit_ids, 1), 0);
  if v_available < p_quantity then
    raise exception 'Only % unit(s) available for those dates (requested %).',
      v_available, p_quantity;
  end if;

  foreach v_unit_id in array v_unit_ids loop
    begin
      insert into public.equipment_reservations (
        equipment_unit_id, source_type, source_id,
        reserved_from, reserved_to, status, hold_expires_at
      )
      values (
        v_unit_id, p_source_type, p_source_id,
        p_reserved_from, p_reserved_to, 'held', p_hold_expires_at
      )
      returning * into v_reservation;
    exception
      when unique_violation then
        raise exception 'This booking already has an active reservation for one of the selected units.';
      when exclusion_violation then
        raise exception 'One or more selected units are no longer available for those dates.';
    end;

    v_result := v_result || to_jsonb(v_reservation);
  end loop;

  return v_result;
end;
$$;

comment on function public.hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, text, uuid) is
  'Allocate quantity available units of a model and create held reservations for a booking; returns the created reservation rows.';

-- Turn every held reservation for a booking into confirmed (clearing the hold
-- deadline). Already-confirmed rows are left alone, so retries are safe.
create function public.confirm_equipment_reservations(
  p_source_type text,
  p_source_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservations public.equipment_reservations[];
  v_result jsonb;
begin
  if p_source_type is null or p_source_type not in ('rental', 'service_booking') then
    raise exception 'Source type must be rental or service_booking.';
  end if;
  if p_source_id is null then
    raise exception 'Source id is required.';
  end if;

  select array_agg(r order by r.equipment_unit_id)
    into v_reservations
    from (
      select *
        from public.equipment_reservations
       where source_type = p_source_type
         and source_id = p_source_id
       order by equipment_unit_id
       for update
    ) r;

  if v_reservations is null then
    raise exception 'No reservations found for this booking.';
  end if;

  if exists (
    select 1
      from unnest(v_reservations) r
     where r.status not in ('held', 'confirmed')
  ) then
    raise exception 'Only held reservations can be confirmed.';
  end if;

  if exists (
    select 1
      from unnest(v_reservations) r
     where r.status = 'held'
       and r.hold_expires_at <= now()
  ) then
    raise exception 'One or more holds have expired.';
  end if;

  update public.equipment_reservations
     set status = 'confirmed',
         hold_expires_at = null
   where source_type = p_source_type
     and source_id = p_source_id
     and status = 'held';

  select jsonb_agg(to_jsonb(r) order by r.equipment_unit_id)
    into v_result
    from public.equipment_reservations r
   where r.source_type = p_source_type
     and r.source_id = p_source_id;

  return v_result;
end;
$$;

comment on function public.confirm_equipment_reservations(text, uuid) is
  'Confirm all held reservations for a booking; fails if any hold has expired or any reservation is no longer held/confirmed.';

-- Release or cancel a booking's reservations, freeing the window. Cancelling
-- is allowed for held/confirmed rows only; equipment already out must be
-- released through the return flow instead.
create function public.release_equipment_reservations(
  p_source_type text,
  p_source_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if p_source_type is null or p_source_type not in ('rental', 'service_booking') then
    raise exception 'Source type must be rental or service_booking.';
  end if;
  if p_source_id is null then
    raise exception 'Source id is required.';
  end if;
  if p_status is null or p_status not in ('released', 'cancelled') then
    raise exception 'Release status must be released or cancelled.';
  end if;

  perform r.id
    from public.equipment_reservations r
   where r.source_type = p_source_type
     and r.source_id = p_source_id
   order by r.equipment_unit_id
   for update;

  if not found then
    raise exception 'No reservations found for this booking.';
  end if;

  if p_status = 'cancelled' and exists (
    select 1
      from public.equipment_reservations r
     where r.source_type = p_source_type
       and r.source_id = p_source_id
       and r.status = 'out'
  ) then
    raise exception 'Out reservations cannot be cancelled; release them instead.';
  end if;

  update public.equipment_reservations
     set status = p_status,
         hold_expires_at = null
   where source_type = p_source_type
     and source_id = p_source_id
     and status in ('held', 'confirmed', 'out');

  select jsonb_agg(to_jsonb(r) order by r.equipment_unit_id)
    into v_result
    from public.equipment_reservations r
   where r.source_type = p_source_type
     and r.source_id = p_source_id;

  return v_result;
end;
$$;

comment on function public.release_equipment_reservations(text, uuid, text) is
  'Release or cancel a booking''s active reservations; out rows can only be released, never cancelled.';

-- Function privileges: availability is callable by signed-in customers,
-- while reservation lifecycle RPCs are server-side only (service_role).
revoke execute on function public.equipment_availability(uuid, timestamptz, timestamptz)
  from public, anon;
grant execute on function public.equipment_availability(uuid, timestamptz, timestamptz)
  to authenticated, service_role;

revoke execute on function public.hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, text, uuid)
  from public, anon, authenticated;
grant execute on function public.hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, text, uuid)
  to service_role;

revoke execute on function public.confirm_equipment_reservations(text, uuid)
  from public, anon, authenticated;
grant execute on function public.confirm_equipment_reservations(text, uuid)
  to service_role;

revoke execute on function public.release_equipment_reservations(text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.release_equipment_reservations(text, uuid, text)
  to service_role;

-- Row Level Security ----------------------------------------------------------

alter table public.equipment_reservations enable row level security;

-- Admins can read reservation rows; customers only see aggregate availability
-- through the security-definer RPC above.
create policy equipment_reservations_select_admin
  on public.equipment_reservations
  for select
  to authenticated
  using ((select public.is_admin()));

-- No insert/update/delete policies: writes go through the service-role RPCs.
revoke all on public.equipment_reservations from anon, authenticated;

grant select on public.equipment_reservations to authenticated;
grant all on public.equipment_reservations to service_role;
