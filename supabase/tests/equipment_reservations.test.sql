-- Equipment reservations: overlap protection, hold expiry, confirmation,
-- release/cancel, customer-safe availability, and RLS/grants.
--
-- Runs with `npm run test:db`, which needs TEST_DATABASE_URL. The runner wraps
-- this file in a transaction and rolls it back. Each check raises with a
-- readable message so a failure points at the rule that broke.

-- Fixtures -------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values
  (
    '1a000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'res-admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"admin"}', '{"full_name":"Reservation Admin"}'
  ),
  (
    '1a000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000000',
    'authenticated', 'authenticated', 'res-customer@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Reservation Customer"}'
  );

insert into public.equipment_categories (id, name)
values ('1c000000-0000-4000-8000-000000000001', 'Reservation Gear');

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock
)
values
  (
    '1e000000-0000-4000-8000-000000000001',
    '1c000000-0000-4000-8000-000000000001',
    'Reservation Camera', 2500, 120000, 0
  ),
  (
    '1e000000-0000-4000-8000-000000000002',
    '1c000000-0000-4000-8000-000000000001',
    'Archived Reservation Camera', 1000, 10000, 0
  );

set local role service_role;

insert into public.equipment_units (id, equipment_id, serial_number, status)
values
  ('1f000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'RES-UNIT-1', 'available'),
  ('1f000000-0000-4000-8000-000000000002', '1e000000-0000-4000-8000-000000000001', 'RES-UNIT-2', 'available'),
  ('1f000000-0000-4000-8000-000000000003', '1e000000-0000-4000-8000-000000000001', 'RES-UNIT-3', 'available'),
  ('1f000000-0000-4000-8000-000000000004', '1e000000-0000-4000-8000-000000000001', 'RES-UNIT-4', 'maintenance'),
  ('1f000000-0000-4000-8000-000000000005', '1e000000-0000-4000-8000-000000000002', 'RES-ARCHIVED-1', 'available');

update public.equipment
   set archived = true
 where id = '1e000000-0000-4000-8000-000000000002';

-- Schema shape ---------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'btree_gist') then
    raise exception 'btree_gist extension must be installed';
  end if;

  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.equipment_reservations'::regclass
       and conname = 'equipment_reservations_no_overlap'
       and contype = 'x'
  ) then
    raise exception 'equipment_reservations must have a GiST exclusion constraint';
  end if;

  if to_regclass('public.equipment_reservations_source_unit_active_key') is null then
    raise exception 'active source/unit unique index must exist';
  end if;
end $$;

-- Hold allocation and date-window availability -------------------------------

do $$
declare
  v_holds jsonb;
  v_counts jsonb;
  v_distinct_units integer;
  v_stock integer;
begin
  -- 3 available units and 1 in maintenance: total counts every physical unit.
  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-01-08 09:00+00', '2030-01-14 09:00+00'
  );
  if (v_counts->>'available')::integer <> 3 or (v_counts->>'total')::integer <> 4 then
    raise exception 'initial availability must be 3 available of 4 total (got %)', v_counts;
  end if;

  v_holds := public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001',
    2,
    '2030-01-10 09:00+00',
    '2030-01-12 09:00+00',
    now() + interval '1 hour',
    'rental',
    '2a000000-0000-4000-8000-000000000001'
  );

  if jsonb_typeof(v_holds) <> 'array' or jsonb_array_length(v_holds) <> 2 then
    raise exception 'holding 2 units must return 2 reservation rows (got %)', v_holds;
  end if;

  if exists (
    select 1
      from jsonb_array_elements(v_holds) e
     where e->>'status' <> 'held'
        or e->>'source_type' <> 'rental'
        or e->>'source_id' <> '2a000000-0000-4000-8000-000000000001'
        or (e->>'reserved_from')::timestamptz <> '2030-01-10 09:00+00'::timestamptz
        or (e->>'reserved_to')::timestamptz <> '2030-01-12 09:00+00'::timestamptz
        or nullif(e->>'hold_expires_at', '') is null
        or e->>'equipment_unit_id' = '1f000000-0000-4000-8000-000000000004'
  ) then
    raise exception 'held rows must carry source, window, expiry, and pick only available units (got %)', v_holds;
  end if;

  select count(distinct (e->>'equipment_unit_id')::uuid)
    into v_distinct_units
    from jsonb_array_elements(v_holds) e;
  if v_distinct_units <> 2 then
    raise exception 'a quantity hold must allocate distinct units (got %)', v_distinct_units;
  end if;

  -- Half-open window: the two held units reduce availability for an
  -- overlapping window, including a partial overlap at either edge.
  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-01-10 09:00+00', '2030-01-12 09:00+00'
  );
  if (v_counts->>'available')::integer <> 1 or (v_counts->>'total')::integer <> 4 then
    raise exception 'overlapping window must report 1 available of 4 total (got %)', v_counts;
  end if;

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-01-09 09:00+00', '2030-01-10 10:00+00'
  );
  if (v_counts->>'available')::integer <> 1 then
    raise exception 'a window overlapping the start must see the holds (got %)', v_counts;
  end if;

  -- Adjacent windows (ending at start / starting at end) do not overlap.
  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-01-12 09:00+00', '2030-01-14 09:00+00'
  );
  if (v_counts->>'available')::integer <> 3 then
    raise exception 'a window starting at reserved_to must not see the holds (got %)', v_counts;
  end if;

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-01-08 09:00+00', '2030-01-10 09:00+00'
  );
  if (v_counts->>'available')::integer <> 3 then
    raise exception 'a window ending at reserved_from must not see the holds (got %)', v_counts;
  end if;

  -- Future holds do not change current physical unit availability/stock.
  select stock into v_stock
    from public.equipment
   where id = '1e000000-0000-4000-8000-000000000001';
  if v_stock <> 3 then
    raise exception 'future holds must not change equipment.stock (expected 3, got %)', v_stock;
  end if;
end $$;

-- Hold validation ------------------------------------------------------------

do $$
begin
  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 0,
      '2030-01-10 09:00+00', '2030-01-12 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'zero quantity must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'zero quantity must be rejected' then raise; end if;
      if sqlerrm <> 'Quantity must be at least 1.' then
        raise exception 'unexpected error for zero quantity: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 1,
      '2030-01-12 09:00+00', '2030-01-12 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'an empty reservation window must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'an empty reservation window must be rejected' then raise; end if;
      if sqlerrm <> 'Reservation end must be after start.' then
        raise exception 'unexpected error for empty window: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 1,
      '2030-01-10 09:00+00', '2030-01-12 09:00+00',
      now() - interval '1 minute', 'rental', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'a past hold expiry must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'a past hold expiry must be rejected' then raise; end if;
      if sqlerrm <> 'Hold expiry must be in the future.' then
        raise exception 'unexpected error for past expiry: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 1,
      '2030-01-10 09:00+00', '2030-01-12 09:00+00',
      now() + interval '1 hour', 'walk_in', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'an unknown source type must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'an unknown source type must be rejected' then raise; end if;
      if sqlerrm <> 'Source type must be rental or service_booking.' then
        raise exception 'unexpected error for source type: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 1,
      '2030-01-10 09:00+00', '2030-01-12 09:00+00',
      now() + interval '1 hour', 'rental', null
    );
    raise exception 'a missing source id must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'a missing source id must be rejected' then raise; end if;
      if sqlerrm <> 'Source id is required.' then
        raise exception 'unexpected error for source id: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000002', 1,
      '2030-01-10 09:00+00', '2030-01-12 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'holding archived equipment must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'holding archived equipment must be rejected' then raise; end if;
      if sqlerrm <> 'Equipment not found or archived.' then
        raise exception 'unexpected error for archived equipment: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000099', 1,
      '2030-01-10 09:00+00', '2030-01-12 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'holding unknown equipment must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'holding unknown equipment must be rejected' then raise; end if;
      if sqlerrm <> 'Equipment not found or archived.' then
        raise exception 'unexpected error for unknown equipment: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 2,
      '2030-01-10 09:00+00', '2030-01-12 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'over-requesting available units must be rejected';
  exception
    when raise_exception then
      if sqlerrm = 'over-requesting available units must be rejected' then raise; end if;
      if sqlerrm <> 'Only 1 unit(s) available for those dates (requested 2).' then
        raise exception 'unexpected error for over-request: %', sqlerrm;
      end if;
  end;
end $$;

-- Exclusion constraint, adjacent windows, and row checks ----------------------

do $$
declare
  v_unit_id uuid;
  v_counts jsonb;
begin
  select equipment_unit_id
    into v_unit_id
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000001'
   order by equipment_unit_id
   limit 1;

  begin
    insert into public.equipment_reservations (
      equipment_unit_id, source_type, source_id,
      reserved_from, reserved_to, status, hold_expires_at
    )
    values (
      v_unit_id, 'rental', '2a000000-0000-4000-8000-000000000002',
      '2030-01-11 09:00+00', '2030-01-13 09:00+00',
      'held', now() + interval '1 hour'
    );
    raise exception 'an overlapping active reservation must fail the exclusion constraint';
  exception
    when exclusion_violation then null;
  end;

  -- Adjacent interval for the same unit is allowed.
  insert into public.equipment_reservations (
    equipment_unit_id, source_type, source_id,
    reserved_from, reserved_to, status, hold_expires_at
  )
  values (
    v_unit_id, 'rental', '2a000000-0000-4000-8000-000000000002',
    '2030-01-12 09:00+00', '2030-01-14 09:00+00',
    'held', now() + interval '1 hour'
  );

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-01-12 09:00+00', '2030-01-14 09:00+00'
  );
  if (v_counts->>'available')::integer <> 2 then
    raise exception 'adjacent reservation must reduce availability by 1 (got %)', v_counts;
  end if;
end $$;

do $$
begin
  begin
    insert into public.equipment_reservations (
      equipment_unit_id, source_type, source_id,
      reserved_from, reserved_to, status, hold_expires_at
    )
    values (
      '1f000000-0000-4000-8000-000000000001', 'rental',
      '2a000000-0000-4000-8000-000000000010',
      '2030-05-01 09:00+00', '2030-05-01 09:00+00',
      'held', now() + interval '1 hour'
    );
    raise exception 'reserved_to must be after reserved_from';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.equipment_reservations (
      equipment_unit_id, source_type, source_id,
      reserved_from, reserved_to, status, hold_expires_at
    )
    values (
      '1f000000-0000-4000-8000-000000000001', 'rental',
      '2a000000-0000-4000-8000-000000000011',
      '2030-05-01 09:00+00', '2030-05-02 09:00+00',
      'held', null
    );
    raise exception 'a held reservation requires hold_expires_at';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.equipment_reservations (
      equipment_unit_id, source_type, source_id,
      reserved_from, reserved_to, status, hold_expires_at
    )
    values (
      '1f000000-0000-4000-8000-000000000001', 'rental',
      '2a000000-0000-4000-8000-000000000012',
      '2030-05-01 09:00+00', '2030-05-02 09:00+00',
      'confirmed', now() + interval '1 hour'
    );
    raise exception 'a non-held reservation must clear hold_expires_at';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.equipment_reservations (
      equipment_unit_id, source_type, source_id,
      reserved_from, reserved_to, status, hold_expires_at
    )
    values (
      '1f000000-0000-4000-8000-000000000001', 'rental',
      '2a000000-0000-4000-8000-000000000013',
      '2030-05-01 09:00+00', '2030-05-02 09:00+00',
      'pending', null
    );
    raise exception 'an invalid reservation status must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.equipment_reservations (
      equipment_unit_id, source_type, source_id,
      reserved_from, reserved_to, status, hold_expires_at
    )
    values (
      '1f000000-0000-4000-8000-000000000001', 'walk_in',
      '2a000000-0000-4000-8000-000000000014',
      '2030-05-01 09:00+00', '2030-05-02 09:00+00',
      'held', now() + interval '1 hour'
    );
    raise exception 'an invalid source type must fail';
  exception
    when check_violation then null;
  end;
end $$;

-- Expired holds do not block availability or new holds -----------------------

do $$
declare
  v_holds jsonb;
  v_counts jsonb;
  v_old public.equipment_reservations;
  v_new public.equipment_reservations;
begin
  v_holds := public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 1,
    '2030-06-01 09:00+00', '2030-06-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000003'
  );

  update public.equipment_reservations
     set hold_expires_at = now() - interval '1 minute'
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000003';

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-06-01 09:00+00', '2030-06-03 09:00+00'
  );
  if (v_counts->>'available')::integer <> 3 then
    raise exception 'an expired hold must not reduce availability (got %)', v_counts;
  end if;

  v_holds := public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 1,
    '2030-06-01 09:00+00', '2030-06-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000004'
  );
  if jsonb_array_length(v_holds) <> 1 then
    raise exception 'a new hold must succeed where the old hold expired (got %)', v_holds;
  end if;

  select * into v_old
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000003';
  if v_old.status <> 'expired' or v_old.hold_expires_at is not null then
    raise exception 'lapsed hold must be marked expired and cleared (got % / %)',
      v_old.status, v_old.hold_expires_at;
  end if;

  select * into v_new
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000004';
  if v_new.status <> 'held' or v_new.hold_expires_at is null then
    raise exception 'replacement hold must be active (got % / %)',
      v_new.status, v_new.hold_expires_at;
  end if;

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-06-01 09:00+00', '2030-06-03 09:00+00'
  );
  if (v_counts->>'available')::integer <> 2 then
    raise exception 'replacement hold must reduce availability to 2 (got %)', v_counts;
  end if;

  perform public.release_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000004', 'cancelled'
  );
end $$;

-- Confirm, release, and cancel ------------------------------------------------

do $$
declare
  v_rows jsonb;
  v_counts jsonb;
begin
  perform public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 2,
    '2030-02-01 09:00+00', '2030-02-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000005'
  );

  v_rows := public.confirm_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000005'
  );
  if jsonb_array_length(v_rows) <> 2
     or exists (
       select 1
         from jsonb_array_elements(v_rows) e
        where e->>'status' <> 'confirmed'
           or e->>'hold_expires_at' is not null
     ) then
    raise exception 'confirm must mark holds confirmed and clear expiry (got %)', v_rows;
  end if;

  -- Retrying confirmation is safe.
  v_rows := public.confirm_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000005'
  );
  if jsonb_array_length(v_rows) <> 2
     or exists (
       select 1 from jsonb_array_elements(v_rows) e where e->>'status' <> 'confirmed'
     ) then
    raise exception 'confirm must be idempotent (got %)', v_rows;
  end if;

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-02-01 09:00+00', '2030-02-03 09:00+00'
  );
  if (v_counts->>'available')::integer <> 1 then
    raise exception 'confirmed reservations must still block availability (got %)', v_counts;
  end if;

  v_rows := public.release_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000005', 'released'
  );
  if exists (
    select 1
      from jsonb_array_elements(v_rows) e
     where e->>'status' <> 'released'
        or e->>'hold_expires_at' is not null
  ) then
    raise exception 'release must mark rows released and clear expiry (got %)', v_rows;
  end if;

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-02-01 09:00+00', '2030-02-03 09:00+00'
  );
  if (v_counts->>'available')::integer <> 3 then
    raise exception 'released reservations must free availability (got %)', v_counts;
  end if;

  -- The freed units can be held again for the same window, then cancelled.
  perform public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 2,
    '2030-02-01 09:00+00', '2030-02-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000007'
  );
  perform public.confirm_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000007'
  );
  v_rows := public.release_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000007', 'cancelled'
  );
  if exists (
    select 1
      from jsonb_array_elements(v_rows) e
     where e->>'status' <> 'cancelled'
        or e->>'hold_expires_at' is not null
  ) then
    raise exception 'cancel must mark rows cancelled and clear expiry (got %)', v_rows;
  end if;

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-02-01 09:00+00', '2030-02-03 09:00+00'
  );
  if (v_counts->>'available')::integer <> 3 then
    raise exception 'cancelled reservations must free availability (got %)', v_counts;
  end if;
end $$;

-- Expired holds cannot be confirmed ------------------------------------------

do $$
declare
  v_status text;
  v_expiry timestamptz;
begin
  perform public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 1,
    '2030-07-01 09:00+00', '2030-07-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000008'
  );
  update public.equipment_reservations
     set hold_expires_at = now() - interval '1 minute'
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000008';

  begin
    perform public.confirm_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000008'
    );
    raise exception 'confirming an expired hold must fail';
  exception
    when raise_exception then
      if sqlerrm = 'confirming an expired hold must fail' then raise; end if;
      if sqlerrm <> 'One or more holds have expired.' then
        raise exception 'unexpected error confirming expired hold: %', sqlerrm;
      end if;
  end;

  select status, hold_expires_at into v_status, v_expiry
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000008';
  if v_status <> 'held' or v_expiry is null then
    raise exception 'failed confirmation must leave the expired hold untouched (got % / %)',
      v_status, v_expiry;
  end if;

  -- The next hold request for that window cleans it up.
  perform public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 1,
    '2030-07-01 09:00+00', '2030-07-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000009'
  );
  perform public.release_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000009', 'cancelled'
  );
end $$;

-- Out units block availability and can only be released ---------------------

do $$
declare
  v_rows jsonb;
  v_counts jsonb;
begin
  perform public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 1,
    '2030-08-01 09:00+00', '2030-08-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000010'
  );
  perform public.confirm_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000010'
  );
  update public.equipment_reservations
     set status = 'out'
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000010';

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-08-01 09:00+00', '2030-08-03 09:00+00'
  );
  if (v_counts->>'available')::integer <> 2 then
    raise exception 'out units must still block availability (got %)', v_counts;
  end if;

  begin
    perform public.release_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000010', 'cancelled'
    );
    raise exception 'cancelling an out reservation must fail';
  exception
    when raise_exception then
      if sqlerrm = 'cancelling an out reservation must fail' then raise; end if;
      if sqlerrm <> 'Out reservations cannot be cancelled; release them instead.' then
        raise exception 'unexpected error cancelling out reservation: %', sqlerrm;
      end if;
  end;

  v_rows := public.release_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000010', 'released'
  );
  if exists (
    select 1 from jsonb_array_elements(v_rows) e where e->>'status' <> 'released'
  ) then
    raise exception 'out reservation must be releasable (got %)', v_rows;
  end if;

  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-08-01 09:00+00', '2030-08-03 09:00+00'
  );
  if (v_counts->>'available')::integer <> 3 then
    raise exception 'released out unit must free availability (got %)', v_counts;
  end if;

  begin
    perform public.release_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000010', 'held'
    );
    raise exception 'releasing to a non-terminal status must fail';
  exception
    when raise_exception then
      if sqlerrm = 'releasing to a non-terminal status must fail' then raise; end if;
      if sqlerrm <> 'Release status must be released or cancelled.' then
        raise exception 'unexpected error for release status: %', sqlerrm;
      end if;
  end;
end $$;

-- Lifecycle validation --------------------------------------------------------

do $$
begin
  begin
    perform public.confirm_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000099'
    );
    raise exception 'confirming an unknown booking must fail';
  exception
    when raise_exception then
      if sqlerrm = 'confirming an unknown booking must fail' then raise; end if;
      if sqlerrm <> 'No reservations found for this booking.' then
        raise exception 'unexpected error confirming unknown booking: %', sqlerrm;
      end if;
  end;

  begin
    perform public.release_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000099', 'released'
    );
    raise exception 'releasing an unknown booking must fail';
  exception
    when raise_exception then
      if sqlerrm = 'releasing an unknown booking must fail' then raise; end if;
      if sqlerrm <> 'No reservations found for this booking.' then
        raise exception 'unexpected error releasing unknown booking: %', sqlerrm;
      end if;
  end;

  begin
    perform public.confirm_equipment_reservations(
      'walk_in', '2a000000-0000-4000-8000-000000000010'
    );
    raise exception 'confirming with an invalid source type must fail';
  exception
    when raise_exception then
      if sqlerrm = 'confirming with an invalid source type must fail' then raise; end if;
      if sqlerrm <> 'Source type must be rental or service_booking.' then
        raise exception 'unexpected error for confirm source type: %', sqlerrm;
      end if;
  end;

  begin
    perform public.confirm_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000010'
    );
    raise exception 'confirming a released booking must fail';
  exception
    when raise_exception then
      if sqlerrm = 'confirming a released booking must fail' then raise; end if;
      if sqlerrm <> 'Only held reservations can be confirmed.' then
        raise exception 'unexpected error confirming released booking: %', sqlerrm;
      end if;
  end;

  begin
    perform public.equipment_availability(
      '1e000000-0000-4000-8000-000000000001',
      '2030-01-12 09:00+00', '2030-01-12 09:00+00'
    );
    raise exception 'availability with an empty window must fail';
  exception
    when raise_exception then
      if sqlerrm = 'availability with an empty window must fail' then raise; end if;
      if sqlerrm <> 'Reservation end must be after start.' then
        raise exception 'unexpected error for availability window: %', sqlerrm;
      end if;
  end;
end $$;

-- A booking cannot keep two active reservations for the same physical unit ----

do $$
declare
  v_first_unit uuid;
begin
  perform public.hold_equipment_units(
    '1e000000-0000-4000-8000-000000000001', 1,
    '2030-09-01 09:00+00', '2030-09-03 09:00+00',
    now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000011'
  );
  select equipment_unit_id into v_first_unit
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = '2a000000-0000-4000-8000-000000000011'
     and status = 'held';

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 1,
      '2030-09-03 09:00+00', '2030-09-05 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000011'
    );
    raise exception 'a booking must not hold the same unit twice';
  exception
    when raise_exception then
      if sqlerrm = 'a booking must not hold the same unit twice' then raise; end if;
      if sqlerrm <> 'This booking already has an active reservation for one of the selected units.' then
        raise exception 'unexpected error for duplicate active unit: %', sqlerrm;
      end if;
  end;

  perform public.release_equipment_reservations(
    'rental', '2a000000-0000-4000-8000-000000000011', 'cancelled'
  );
end $$;

-- Grants + RLS (customer, admin, anon) ----------------------------------------

reset role;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"1a000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_counts jsonb;
  v_rows bigint;
begin
  v_counts := public.equipment_availability(
    '1e000000-0000-4000-8000-000000000001',
    '2030-01-10 09:00+00', '2030-01-12 09:00+00'
  );
  if (v_counts->>'available')::integer <> 1 or (v_counts->>'total')::integer <> 4 then
    raise exception 'customer availability RPC must return aggregate counts (got %)', v_counts;
  end if;

  select count(*) into v_rows from public.equipment_reservations;
  if v_rows <> 0 then
    raise exception 'customer must not read reservation rows (got % rows)', v_rows;
  end if;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 1,
      '2030-10-01 09:00+00', '2030-10-02 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000020'
    );
    raise exception 'customer must not call hold_equipment_units';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.confirm_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000001'
    );
    raise exception 'customer must not call confirm_equipment_reservations';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.release_equipment_reservations(
      'rental', '2a000000-0000-4000-8000-000000000001', 'released'
    );
    raise exception 'customer must not call release_equipment_reservations';
  exception
    when insufficient_privilege then null;
  end;
end $$;

select set_config(
  'request.jwt.claims',
  '{"sub":"1a000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}',
  true
);

do $$
declare
  v_rows bigint;
begin
  select count(*) into v_rows from public.equipment_reservations;
  if v_rows = 0 then
    raise exception 'admin must be able to read reservation rows';
  end if;

  begin
    perform public.hold_equipment_units(
      '1e000000-0000-4000-8000-000000000001', 1,
      '2030-10-01 09:00+00', '2030-10-02 09:00+00',
      now() + interval '1 hour', 'rental', '2a000000-0000-4000-8000-000000000021'
    );
    raise exception 'admin must not call service-role lifecycle RPCs directly';
  exception
    when insufficient_privilege then null;
  end;
end $$;

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  v_rows bigint;
begin
  begin
    perform public.equipment_availability(
      '1e000000-0000-4000-8000-000000000001',
      '2030-01-10 09:00+00', '2030-01-12 09:00+00'
    );
    raise exception 'anon must not call equipment_availability';
  exception
    when insufficient_privilege then null;
  end;

  begin
    select count(*) into v_rows from public.equipment_reservations;
    raise exception 'anon must not read reservation rows';
  exception
    when insufficient_privilege then null;
  end;
end $$;
