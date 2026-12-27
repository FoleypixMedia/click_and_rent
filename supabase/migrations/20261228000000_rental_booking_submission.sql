-- Rental booking submission, hold expiry, status transitions, and the
-- append-only status event log (Scrum 31).
--
-- A submitted booking starts `pending` with held reservations for 24 hours.
-- Lapsed pending bookings expire lazily (customer/admin reads and lifecycle
-- RPCs sweep them) and the reservation ledger now links directly to rentals.
-- Every booking creation and status change is appended to
-- `rental_status_events` by a database trigger, so no write path can skip the
-- audit trail.

-- Booking lifecycle columns and event log -------------------------------------

alter table public.rentals
  add column hold_expires_at timestamptz,
  add column submission_key uuid;

comment on column public.rentals.hold_expires_at is
  'Pending booking hold deadline; set while pending and cleared on every other status.';
comment on column public.rentals.submission_key is
  'Client-generated idempotency key, unique per customer, so retries return the submitted booking.';

alter table public.rentals
  add constraint rentals_hold_expiry_check
  check (
    (status = 'pending' and hold_expires_at is not null)
    or (status <> 'pending' and hold_expires_at is null)
  );

create unique index rentals_customer_submission_key_key
  on public.rentals (customer_id, submission_key)
  where submission_key is not null;

create table public.rental_status_events (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals (id) on delete cascade,
  from_status text
    check (from_status in (
      'pending', 'confirmed', 'ongoing', 'completed', 'cancelled', 'expired'
    )),
  to_status text not null
    check (to_status in (
      'pending', 'confirmed', 'ongoing', 'completed', 'cancelled', 'expired'
    )),
  actor_id uuid,
  actor_role text not null
    check (actor_role in ('customer', 'admin', 'system')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);

comment on table public.rental_status_events is
  'Append-only trace of rental booking statuses: creation and every allowed transition with actor and optional note.';

comment on column public.rental_status_events.from_status is
  'Previous status; null for the creation event.';
comment on column public.rental_status_events.actor_id is
  'Auth/profile id of the customer or admin who acted; null for system actions. Not a foreign key so historical events survive account deletion.';

create index rental_status_events_rental_id_idx
  on public.rental_status_events (rental_id, created_at, id);

-- Booking status transition graph and event log triggers ----------------------

create function public.validate_rental_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_allowed boolean := false;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  case old.status
    when 'pending' then
      v_allowed := new.status in ('confirmed', 'cancelled', 'expired');
    when 'confirmed' then
      v_allowed := new.status in ('ongoing', 'cancelled');
    when 'ongoing' then
      v_allowed := new.status = 'completed';
    else
      v_allowed := false;
  end case;

  if not v_allowed then
    raise exception 'Invalid booking status transition: % to %.',
      old.status, new.status;
  end if;

  return new;
end;
$$;

create trigger rentals_validate_status_transition
  before update of status on public.rentals
  for each row
  execute function public.validate_rental_status_transition();

create function public.log_rental_status_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
  v_note text;
begin
  v_actor_id := nullif(current_setting('app.rental_actor_id', true), '')::uuid;
  v_actor_role := coalesce(
    nullif(current_setting('app.rental_actor_role', true), ''),
    'system'
  );
  if v_actor_role not in ('customer', 'admin', 'system') then
    v_actor_role := 'system';
  end if;

  if tg_op = 'INSERT' then
    insert into public.rental_status_events (
      rental_id, from_status, to_status, actor_id, actor_role, note
    )
    values (new.id, null, new.status, v_actor_id, v_actor_role, null);
    return new;
  end if;

  if new.status is distinct from old.status then
    v_note := nullif(btrim(coalesce(current_setting('app.rental_status_note', true), '')), '');
    if v_note is not null and char_length(v_note) > 500 then
      raise exception 'Note must be 500 characters or fewer.';
    end if;

    insert into public.rental_status_events (
      rental_id, from_status, to_status, actor_id, actor_role, note
    )
    values (
      new.id, old.status, new.status, v_actor_id, v_actor_role, v_note
    );
  end if;

  return new;
end;
$$;

create trigger rentals_log_status_event
  after insert or update of status on public.rentals
  for each row
  execute function public.log_rental_status_event();

-- The event log is append-only. Updates are always rejected; deletes are only
-- allowed when the parent rental has already been removed by ON DELETE CASCADE.
create function public.prevent_rental_status_event_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'Rental status events are append-only.';
  end if;

  if exists (
    select 1 from public.rentals r where r.id = old.rental_id
  ) then
    raise exception 'Rental status events are append-only.';
  end if;

  return old;
end;
$$;

create trigger rental_status_events_append_only
  before update or delete on public.rental_status_events
  for each row
  execute function public.prevent_rental_status_event_change();

-- Reservation ledger moves from logical source_type/source_id to rental_id ----

drop function public.hold_equipment_selection(text, uuid, jsonb, timestamptz);
drop function public.confirm_equipment_selection(text, uuid, jsonb);
drop function public.reserve_equipment_selection_internal(text, uuid, jsonb, text, timestamptz);
drop function public.hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, text, uuid);
drop function public.confirm_equipment_reservations(text, uuid);
drop function public.release_equipment_reservations(text, uuid, text);

alter table public.equipment_reservations
  add column rental_id uuid references public.rentals (id) on delete cascade;

update public.equipment_reservations r
   set rental_id = r.source_id
 where r.source_type = 'rental'
   and exists (select 1 from public.rentals x where x.id = r.source_id);

delete from public.equipment_reservations where rental_id is null;

alter table public.equipment_reservations
  alter column rental_id set not null;

drop index if exists public.equipment_reservations_source_unit_active_key;
drop index if exists public.equipment_reservations_source_idx;

alter table public.equipment_reservations
  drop column source_type,
  drop column source_id;

create unique index equipment_reservations_rental_unit_active_key
  on public.equipment_reservations (rental_id, equipment_unit_id)
  where status in ('held', 'confirmed', 'out');

create index equipment_reservations_rental_idx
  on public.equipment_reservations (rental_id);

comment on table public.equipment_reservations is
  'One physical equipment unit claimed for [reserved_from, reserved_to) by a rental booking. Active rows (held/confirmed/out) for the same unit cannot overlap.';
comment on column public.equipment_reservations.rental_id is
  'Owning rental booking; reservations are removed with the rental.';

-- Updated reservation RPCs (rental_id instead of logical source) -------------

create function public.reserve_equipment_selection_internal(
  p_rental_id uuid,
  p_lines jsonb,
  p_status text,
  p_hold_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_equipment_ids uuid[];
  v_equipment_id uuid;
  v_group_lines jsonb;
  v_allocation jsonb;
  v_inserted jsonb;
  v_result jsonb := '[]'::jsonb;
  v_expected_equipment integer;
  v_locked_equipment integer;
begin
  if p_rental_id is null then
    raise exception 'Booking id is required.';
  end if;

  -- Lock and verify the owning booking before reading equipment; callers
  -- always lock the booking before equipment rows.
  perform 1
    from public.rentals r
   where r.id = p_rental_id
   for update;
  if not found then
    raise exception 'Booking not found.';
  end if;

  if p_status is null or p_status not in ('held', 'confirmed') then
    raise exception 'Selection reservation status must be held or confirmed.';
  end if;
  if p_status = 'held' then
    if p_hold_expires_at is null or p_hold_expires_at <= now() then
      raise exception 'Hold expiry must be in the future.';
    end if;
  elsif p_hold_expires_at is not null then
    raise exception 'Confirmed reservations must not set a hold expiry.';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Selection lines must be a JSON array.';
  end if;
  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 50 then
    raise exception 'Selection must include between 1 and 50 lines.';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_lines) as x(
        equipment_id uuid,
        reserved_from timestamptz,
        reserved_to timestamptz,
        quantity integer
      )
     where x.equipment_id is null
        or x.reserved_from is null
        or x.reserved_to is null
        or x.reserved_to <= x.reserved_from
        or x.quantity is null
        or x.quantity < 1
        or x.quantity > 99
  ) then
    raise exception 'Each line needs an equipment id, quantity between 1 and 99, and a non-empty reservation window.';
  end if;

  select array_agg(distinct x.equipment_id order by x.equipment_id)
    into v_equipment_ids
    from jsonb_to_recordset(p_lines) as x(
      equipment_id uuid,
      reserved_from timestamptz,
      reserved_to timestamptz,
      quantity integer
    );
  v_expected_equipment := coalesce(array_length(v_equipment_ids, 1), 0);

  -- Sorted row locks serialize competing reservations for the same models and
  -- avoid deadlocks across multi-equipment selections.
  perform e.id
    from public.equipment e
   where e.id = any(v_equipment_ids)
     and not e.archived
   order by e.id
   for update;
  get diagnostics v_locked_equipment = row_count;
  if v_locked_equipment <> v_expected_equipment then
    raise exception 'Equipment not found or archived.';
  end if;

  -- Serialize requests for the same booking after all Equipment locks are
  -- held. Different Equipment sets are still locked in sorted order, so this
  -- cannot deadlock while it stops the same booking from racing onto two models.
  perform pg_advisory_xact_lock(
    hashtextextended('equipment_selection:rental:' || p_rental_id::text, 0)
  );

  -- Free lapsed holds that touch the target models or the same booking
  -- before matching, so neither allocation nor the active-booking check sees
  -- stale holds.
  update public.equipment_reservations r
     set status = 'expired',
         hold_expires_at = null
    from public.equipment_units u
   where r.equipment_unit_id = u.id
     and r.status = 'held'
     and r.hold_expires_at <= now()
     and (
       u.equipment_id = any(v_equipment_ids)
       or r.rental_id = p_rental_id
     );

  if exists (
    select 1
      from public.equipment_reservations r
     where r.rental_id = p_rental_id
       and r.status in ('held', 'confirmed', 'out')
  ) then
    raise exception 'This booking already has active reservations.';
  end if;

  foreach v_equipment_id in array v_equipment_ids loop
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'line_index', (t.ord - 1)::integer,
          'reserved_from', t.line->>'reserved_from',
          'reserved_to', t.line->>'reserved_to',
          'quantity', (t.line->>'quantity')::integer
        )
        order by t.ord
      ),
      '[]'::jsonb
    )
      into v_group_lines
      from jsonb_array_elements(p_lines) with ordinality as t(line, ord)
     where (t.line->>'equipment_id')::uuid = v_equipment_id;

    v_allocation := public.equipment_selection_allocation(
      v_equipment_id,
      v_group_lines
    );
    if (v_allocation->>'feasible')::boolean is not true then
      raise exception 'One or more selected units are no longer available for those dates.';
    end if;

    begin
      with inserted as (
        insert into public.equipment_reservations (
          equipment_unit_id, rental_id,
          reserved_from, reserved_to, status, hold_expires_at
        )
        select
          a.unit_id,
          p_rental_id,
          (p_lines -> a.line_index ->> 'reserved_from')::timestamptz,
          (p_lines -> a.line_index ->> 'reserved_to')::timestamptz,
          p_status,
          p_hold_expires_at
        from (
          select
            (line->>'index')::integer as line_index,
            unit_id::uuid as unit_id
          from jsonb_array_elements(v_allocation->'lines') as line
          cross join lateral jsonb_array_elements_text(line->'units') as unit_id
        ) a
        returning *
      )
      select coalesce(
        jsonb_agg(to_jsonb(i) order by i.reserved_from, i.equipment_unit_id),
        '[]'::jsonb
      )
        into v_inserted
        from inserted i;
    exception
      when exclusion_violation then
        raise exception 'One or more selected units are no longer available for those dates.';
      when unique_violation then
        raise exception 'This booking already has active reservations.';
    end;

    v_result := v_result || v_inserted;
  end loop;

  return v_result;
end;
$$;

comment on function public.reserve_equipment_selection_internal(uuid, jsonb, text, timestamptz) is
  'Internal atomic whole-selection reservation writer: locks target equipment, cleans lapsed holds, assigns exact distinct units, and inserts all held or confirmed rows in one transaction.';

revoke execute on function public.reserve_equipment_selection_internal(uuid, jsonb, text, timestamptz)
  from public, anon, authenticated, service_role;

create function public.hold_equipment_selection(
  p_rental_id uuid,
  p_lines jsonb,
  p_hold_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.reserve_equipment_selection_internal(
    p_rental_id, p_lines, 'held', p_hold_expires_at
  );
end;
$$;

comment on function public.hold_equipment_selection(uuid, jsonb, timestamptz) is
  'Atomically allocate distinct available units for a whole booking selection and create held reservations with one expiry.';

revoke execute on function public.hold_equipment_selection(uuid, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.hold_equipment_selection(uuid, jsonb, timestamptz)
  to service_role;

create function public.confirm_equipment_selection(
  p_rental_id uuid,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.reserve_equipment_selection_internal(
    p_rental_id, p_lines, 'confirmed', null
  );
end;
$$;

comment on function public.confirm_equipment_selection(uuid, jsonb) is
  'Atomically allocate distinct available units for a whole booking selection and create confirmed reservations, preventing competing confirmations from claiming the same stock.';

revoke execute on function public.confirm_equipment_selection(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.confirm_equipment_selection(uuid, jsonb)
  to service_role;

create function public.hold_equipment_units(
  p_equipment_id uuid,
  p_quantity integer,
  p_reserved_from timestamptz,
  p_reserved_to timestamptz,
  p_hold_expires_at timestamptz,
  p_rental_id uuid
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
  if p_rental_id is null then
    raise exception 'Booking id is required.';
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
        equipment_unit_id, rental_id,
        reserved_from, reserved_to, status, hold_expires_at
      )
      values (
        v_unit_id, p_rental_id,
        p_reserved_from, p_reserved_to, 'held', p_hold_expires_at
      )
      returning * into v_reservation;
    exception
      when unique_violation then
        raise exception 'This booking already has an active reservation for one of the selected units.';
      when exclusion_violation then
        raise exception 'One or more selected units are no longer available for those dates.';
      when foreign_key_violation then
        raise exception 'Booking not found.';
    end;

    v_result := v_result || to_jsonb(v_reservation);
  end loop;

  return v_result;
end;
$$;

comment on function public.hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, uuid) is
  'Allocate quantity available units of a model and create held reservations for a rental booking; returns the created reservation rows.';

create function public.confirm_equipment_reservations(p_rental_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservations public.equipment_reservations[];
  v_result jsonb;
begin
  if p_rental_id is null then
    raise exception 'Booking id is required.';
  end if;

  select array_agg(r order by r.equipment_unit_id)
    into v_reservations
    from (
      select *
        from public.equipment_reservations
       where rental_id = p_rental_id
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
       and (r.hold_expires_at is null or r.hold_expires_at <= now())
  ) then
    raise exception 'One or more holds have expired.';
  end if;

  update public.equipment_reservations
     set status = 'confirmed',
         hold_expires_at = null
   where rental_id = p_rental_id
     and status = 'held';

  select jsonb_agg(to_jsonb(r) order by r.equipment_unit_id)
    into v_result
    from public.equipment_reservations r
   where r.rental_id = p_rental_id;

  return v_result;
end;
$$;

comment on function public.confirm_equipment_reservations(uuid) is
  'Confirm all held reservations for a rental booking; fails if any hold has expired or any reservation is no longer held/confirmed.';

create function public.release_equipment_reservations(
  p_rental_id uuid,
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
  if p_rental_id is null then
    raise exception 'Booking id is required.';
  end if;
  if p_status is null or p_status not in ('released', 'cancelled', 'expired') then
    raise exception 'Release status must be released, cancelled, or expired.';
  end if;

  perform r.id
    from public.equipment_reservations r
   where r.rental_id = p_rental_id
   order by r.equipment_unit_id
   for update;

  if not found then
    raise exception 'No reservations found for this booking.';
  end if;

  if p_status = 'cancelled' and exists (
    select 1
      from public.equipment_reservations r
     where r.rental_id = p_rental_id
       and r.status = 'out'
  ) then
    raise exception 'Out reservations cannot be cancelled; release them instead.';
  end if;

  if p_status = 'expired' and exists (
    select 1
      from public.equipment_reservations r
     where r.rental_id = p_rental_id
       and r.status in ('confirmed', 'out')
  ) then
    raise exception 'Only held reservations can expire.';
  end if;

  if p_status = 'expired' then
    update public.equipment_reservations
       set status = p_status,
           hold_expires_at = null
     where rental_id = p_rental_id
       and status = 'held';
  else
    update public.equipment_reservations
       set status = p_status,
           hold_expires_at = null
     where rental_id = p_rental_id
       and status in ('held', 'confirmed', 'out');
  end if;

  select jsonb_agg(to_jsonb(r) order by r.equipment_unit_id)
    into v_result
    from public.equipment_reservations r
   where r.rental_id = p_rental_id;

  return v_result;
end;
$$;

comment on function public.release_equipment_reservations(uuid, text) is
  'Release, cancel, or expire a rental booking''s active reservations; out rows can only be released, never cancelled, and only held rows can expire.';

revoke execute on function public.hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, uuid)
  from public, anon, authenticated;
grant execute on function public.hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, uuid)
  to service_role;

revoke execute on function public.confirm_equipment_reservations(uuid)
  from public, anon, authenticated;
grant execute on function public.confirm_equipment_reservations(uuid)
  to service_role;

revoke execute on function public.release_equipment_reservations(uuid, text)
  from public, anon, authenticated;
grant execute on function public.release_equipment_reservations(uuid, text)
  to service_role;

-- Lazy expiry sweep ------------------------------------------------------------

-- Marks lapsed pending bookings expired and releases their held reservations.
-- Customers may sweep their own bookings; admins and service-role callers may
-- sweep all lapsed bookings. Authored by system in the event log.
create function public.expire_lapsed_rental_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.is_admin(), false);
  v_ids uuid[];
  v_id uuid;
  v_count integer := 0;
begin
  select coalesce(array_agg(t.id order by t.id), '{}'::uuid[])
    into v_ids
    from (
      select r.id
        from public.rentals r
       where r.status = 'pending'
         and r.hold_expires_at is not null
         and r.hold_expires_at <= now()
         and (v_uid is null or v_is_admin or r.customer_id = v_uid)
       order by r.id
       for update skip locked
    ) t;

  perform set_config('app.rental_actor_id', '', true);
  perform set_config('app.rental_actor_role', 'system', true);
  perform set_config('app.rental_status_note', '', true);

  foreach v_id in array v_ids loop
    update public.rentals
       set status = 'expired',
           hold_expires_at = null
     where id = v_id;

    update public.equipment_reservations
       set status = 'expired',
           hold_expires_at = null
     where rental_id = v_id
       and status = 'held';

    v_count := v_count + 1;
  end loop;

  perform set_config('app.rental_actor_role', '', true);

  return v_count;
end;
$$;

comment on function public.expire_lapsed_rental_bookings() is
  'Lazily expire lapsed pending rental bookings and their held reservations, logging a system status event; returns the number expired.';

revoke execute on function public.expire_lapsed_rental_bookings()
  from public, anon;
grant execute on function public.expire_lapsed_rental_bookings()
  to authenticated, service_role;

-- Atomic booking submission ----------------------------------------------------

create function public.submit_rental_booking(
  p_lines jsonb,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_existing jsonb;
  v_elem jsonb;
  v_parsed jsonb := '[]'::jsonb;
  v_equipment_ids uuid[];
  v_equipment_count integer;
  v_locked integer;
  v_eid_text text;
  v_eid uuid;
  v_qty_text text;
  v_qty integer;
  v_start_text text;
  v_end_text text;
  v_start date;
  v_end date;
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_expires timestamptz := now() + interval '24 hours';
  v_rental public.rentals;
  v_reservation_lines jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in to submit a booking.';
  end if;
  if p_idempotency_key is null then
    raise exception 'Submission key is required.';
  end if;

  -- Serialize retries for the same customer + key so a double submit returns
  -- the existing booking instead of racing into a unique violation.
  perform pg_advisory_xact_lock(
    hashtextextended('rental_submission:' || v_uid::text || ':' || p_idempotency_key::text, 0)
  );

  select (to_jsonb(r) - 'submission_key') || jsonb_build_object(
    'rental_items',
    coalesce(
      (
        select jsonb_agg(to_jsonb(i) order by i.start_date, i.end_date, i.id)
          from public.rental_items i
         where i.rental_id = r.id
      ),
      '[]'::jsonb
    )
  )
    into v_existing
    from public.rentals r
   where r.customer_id = v_uid
     and r.submission_key = p_idempotency_key;

  if v_existing is not null then
    return v_existing;
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Selection lines must be a JSON array.';
  end if;
  if jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 50 then
    raise exception 'Selection must include between 1 and 50 lines.';
  end if;

  for v_elem in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.';
    end if;

    v_eid_text := v_elem->>'equipment_id';
    v_qty_text := v_elem->>'quantity';
    v_start_text := v_elem->>'start_date';
    v_end_text := v_elem->>'end_date';

    if v_eid_text is null or v_eid_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.';
    end if;
    v_eid := v_eid_text::uuid;

    if v_qty_text is null or v_qty_text !~ '^[0-9]+$' then
      raise exception 'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.';
    end if;
    v_qty := v_qty_text::integer;
    if v_qty < 1 or v_qty > 99 then
      raise exception 'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.';
    end if;

    if v_start_text is null or v_start_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or v_end_text is null or v_end_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.';
    end if;

    begin
      v_start := v_start_text::date;
      v_end := v_end_text::date;
    exception
      when others then
        raise exception 'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.';
    end;

    if v_end < v_start then
      raise exception 'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.';
    end if;
    if v_start < v_today then
      raise exception 'Rental dates cannot be in the past.';
    end if;

    v_parsed := v_parsed || jsonb_build_object(
      'equipment_id', v_eid,
      'start_date', v_start::text,
      'end_date', v_end::text,
      'reserved_from', (v_start::timestamp at time zone 'Asia/Manila')::text,
      'reserved_to', ((v_end + 1)::timestamp at time zone 'Asia/Manila')::text,
      'quantity', v_qty
    );
  end loop;

  select array_agg(distinct (l->>'equipment_id')::uuid order by (l->>'equipment_id')::uuid)
    into v_equipment_ids
    from jsonb_array_elements(v_parsed) l;
  v_equipment_count := coalesce(array_length(v_equipment_ids, 1), 0);

  perform e.id
    from public.equipment e
   where e.id = any(v_equipment_ids)
     and not e.archived
   order by e.id
   for update;
  get diagnostics v_locked = row_count;
  if v_locked <> v_equipment_count then
    raise exception 'Equipment not found or archived.';
  end if;

  perform set_config('app.rental_actor_id', v_uid::text, true);
  perform set_config('app.rental_actor_role', 'customer', true);
  perform set_config('app.rental_status_note', '', true);

  insert into public.rentals (
    customer_id, status, payment_status, hold_expires_at, submission_key
  )
  values (v_uid, 'pending', 'unpaid', v_expires, p_idempotency_key)
  returning * into v_rental;

  perform set_config('app.rental_actor_id', '', true);
  perform set_config('app.rental_actor_role', '', true);

  insert into public.rental_items (
    rental_id, equipment_id, equipment_name, price_per_day,
    quantity, start_date, end_date
  )
  select
    v_rental.id,
    e.id,
    e.name,
    e.price_per_day,
    (l->>'quantity')::integer,
    (l->>'start_date')::date,
    (l->>'end_date')::date
  from jsonb_array_elements(v_parsed) l
  join public.equipment e on e.id = (l->>'equipment_id')::uuid;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'equipment_id', l->>'equipment_id',
        'reserved_from', l->>'reserved_from',
        'reserved_to', l->>'reserved_to',
        'quantity', (l->>'quantity')::integer
      )
      order by ord
    ),
    '[]'::jsonb
  )
    into v_reservation_lines
    from jsonb_array_elements(v_parsed) with ordinality as t(l, ord);

  perform public.reserve_equipment_selection_internal(
    v_rental.id, v_reservation_lines, 'held', v_expires
  );

  return (
    select (to_jsonb(r) - 'submission_key') || jsonb_build_object(
      'rental_items',
      coalesce(
        (
          select jsonb_agg(to_jsonb(i) order by i.start_date, i.end_date, i.id)
            from public.rental_items i
           where i.rental_id = r.id
        ),
        '[]'::jsonb
      )
    )
    from public.rentals r
    where r.id = v_rental.id
  );
end;
$$;

comment on function public.submit_rental_booking(jsonb, uuid) is
  'Atomically submit a customer rental booking: validates lines, snapshots equipment, creates a pending booking with held reservations for 24 hours, and is idempotent per customer + key.';

revoke execute on function public.submit_rental_booking(jsonb, uuid)
  from public, anon;
grant execute on function public.submit_rental_booking(jsonb, uuid)
  to authenticated, service_role;

-- Atomic status transition -----------------------------------------------------

create function public.transition_rental_booking(
  p_rental_id uuid,
  p_to_status text,
  p_note text default null,
  p_actor_id uuid default null,
  p_actor_role text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_actor_id uuid;
  v_actor_role text;
  v_note text;
  v_to_status text := lower(btrim(coalesce(p_to_status, '')));
  v_booking public.rentals;
  v_updated public.rentals;
  v_allowed boolean := false;
begin
  if p_rental_id is null then
    raise exception 'Booking is required.';
  end if;
  if v_to_status not in (
    'pending', 'confirmed', 'ongoing', 'completed', 'cancelled', 'expired'
  ) then
    raise exception 'Invalid booking status.';
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Note must be 500 characters or fewer.';
  end if;

  if v_uid is not null then
    v_actor_id := v_uid;
    if public.is_admin() then
      v_actor_role := 'admin';
    else
      v_actor_role := 'customer';
    end if;
  else
    if p_actor_id is null then
      raise exception 'Actor is required.';
    end if;
    if p_actor_role is null or p_actor_role not in ('admin', 'customer') then
      raise exception 'Invalid actor role.';
    end if;
    if not exists (
      select 1
        from public.profiles p
       where p.id = p_actor_id
         and p.role = p_actor_role
    ) then
      raise exception 'Actor profile is invalid.';
    end if;
    v_actor_id := p_actor_id;
    v_actor_role := p_actor_role;
  end if;

  select * into v_booking
    from public.rentals
   where id = p_rental_id
   for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_actor_role = 'customer' then
    if v_booking.customer_id <> v_actor_id then
      raise exception 'Booking not found.';
    end if;
    if v_to_status <> 'cancelled' then
      raise exception 'Customers can only cancel their own bookings.';
    end if;
  end if;

  -- A lapsed pending booking expires first and reports the expired outcome.
  if v_booking.status = 'pending'
     and (v_booking.hold_expires_at is null or v_booking.hold_expires_at <= now()) then
    perform set_config('app.rental_actor_id', '', true);
    perform set_config('app.rental_actor_role', 'system', true);
    perform set_config('app.rental_status_note', '', true);

    update public.rentals
       set status = 'expired',
           hold_expires_at = null
     where id = v_booking.id
     returning * into v_updated;

    update public.equipment_reservations
       set status = 'expired',
           hold_expires_at = null
     where rental_id = v_booking.id
       and status = 'held';

    perform set_config('app.rental_actor_role', '', true);

    return jsonb_build_object(
      'ok', false,
      'code', 'expired',
      'error', 'This booking has expired.',
      'booking', to_jsonb(v_updated)
    );
  end if;

  case v_booking.status
    when 'pending' then
      v_allowed := v_to_status in ('confirmed', 'cancelled', 'expired');
    when 'confirmed' then
      v_allowed := v_to_status in ('ongoing', 'cancelled');
    when 'ongoing' then
      v_allowed := v_to_status = 'completed';
    else
      v_allowed := false;
  end case;

  if not v_allowed then
    raise exception 'Invalid booking status transition: % to %.',
      v_booking.status, v_to_status;
  end if;

  -- Sync the reservation ledger with the booking transition.
  if v_booking.status = 'pending' and v_to_status = 'confirmed' then
    if exists (
      select 1
        from public.equipment_reservations r
       where r.rental_id = v_booking.id
         and r.status = 'held'
         and (r.hold_expires_at is null or r.hold_expires_at <= now())
    ) then
      raise exception 'This booking has expired.';
    end if;
    if not exists (
      select 1
        from public.equipment_reservations r
       where r.rental_id = v_booking.id
         and r.status = 'held'
    ) then
      raise exception 'This booking has no active holds to confirm.';
    end if;
    if exists (
      select 1
        from public.equipment_reservations r
       where r.rental_id = v_booking.id
         and r.status in ('confirmed', 'out')
    ) then
      raise exception 'This booking already has confirmed reservations.';
    end if;
    update public.equipment_reservations
       set status = 'confirmed',
           hold_expires_at = null
     where rental_id = v_booking.id
       and status = 'held';
  elsif v_to_status = 'cancelled' then
    if exists (
      select 1
        from public.equipment_reservations r
       where r.rental_id = v_booking.id
         and r.status = 'out'
    ) then
      raise exception 'Out reservations cannot be cancelled.';
    end if;
    update public.equipment_reservations
       set status = 'cancelled',
           hold_expires_at = null
     where rental_id = v_booking.id
       and status in ('held', 'confirmed');
  elsif v_booking.status = 'pending' and v_to_status = 'expired' then
    update public.equipment_reservations
       set status = 'expired',
           hold_expires_at = null
     where rental_id = v_booking.id
       and status = 'held';
  elsif v_booking.status = 'confirmed' and v_to_status = 'ongoing' then
    if exists (
      select 1
        from public.equipment_reservations r
       where r.rental_id = v_booking.id
         and r.status in ('held', 'out')
    ) then
      raise exception 'Booking reservations are not ready for pickup.';
    end if;
    if not exists (
      select 1
        from public.equipment_reservations r
       where r.rental_id = v_booking.id
         and r.status = 'confirmed'
    ) then
      raise exception 'This booking has no confirmed reservations.';
    end if;
    update public.equipment_reservations
       set status = 'out',
           hold_expires_at = null
     where rental_id = v_booking.id
       and status = 'confirmed';
  elsif v_booking.status = 'ongoing' and v_to_status = 'completed' then
    if not exists (
      select 1
        from public.equipment_reservations r
       where r.rental_id = v_booking.id
         and r.status = 'out'
    ) then
      raise exception 'This booking has no checked-out reservations.';
    end if;
    update public.equipment_reservations
       set status = 'released',
           hold_expires_at = null
     where rental_id = v_booking.id
       and status = 'out';
  end if;

  perform set_config('app.rental_actor_id', v_actor_id::text, true);
  perform set_config('app.rental_actor_role', v_actor_role, true);
  perform set_config('app.rental_status_note', coalesce(v_note, ''), true);

  update public.rentals
     set status = v_to_status,
         hold_expires_at = null
   where id = v_booking.id
   returning * into v_updated;

  perform set_config('app.rental_actor_id', '', true);
  perform set_config('app.rental_actor_role', '', true);
  perform set_config('app.rental_status_note', '', true);

  return jsonb_build_object('ok', true, 'booking', to_jsonb(v_updated));
end;
$$;

comment on function public.transition_rental_booking(uuid, text, text, uuid, text) is
  'Atomically transition a rental booking along the allowed status graph, sync reservations, and append the actor-attributed status event.';

revoke execute on function public.transition_rental_booking(uuid, text, text, uuid, text)
  from public, anon;
grant execute on function public.transition_rental_booking(uuid, text, text, uuid, text)
  to authenticated, service_role;

-- Function privileges: triggers are not callable over the API.
revoke all on function public.validate_rental_status_transition()
  from public, anon, authenticated;
revoke all on function public.log_rental_status_event()
  from public, anon, authenticated;
revoke all on function public.prevent_rental_status_event_change()
  from public, anon, authenticated;

-- Row Level Security and privileges for the event log --------------------------

alter table public.rental_status_events enable row level security;

create policy rental_status_events_select_own
  on public.rental_status_events
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.rentals r
       where r.id = rental_status_events.rental_id
         and r.customer_id = (select auth.uid())
    )
  );

create policy rental_status_events_select_admin
  on public.rental_status_events
  for select
  to authenticated
  using ((select public.is_admin()));

revoke all on public.rental_status_events from public, anon, authenticated;
grant select on public.rental_status_events to authenticated;
grant select, insert on public.rental_status_events to service_role;
