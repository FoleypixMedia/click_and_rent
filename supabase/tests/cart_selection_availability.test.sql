-- Equipment selection availability: exact unit assignment for overlapping and
-- disjoint cart lines, expiry handling, validation, and role grants.
--
-- Runs under scripts/test-db.mjs in a rolled-back transaction.

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values (
  '2b000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'selection-customer@test.local',
  crypt('password-123', gen_salt('bf')), now(),
  '{"role":"customer"}', '{"full_name":"Selection Customer"}'
);

insert into public.equipment_categories (id, name)
values ('2c000000-0000-4000-8000-000000000001', 'Selection Gear');

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock
)
values (
  '2e000000-0000-4000-8000-000000000001',
  '2c000000-0000-4000-8000-000000000001',
  'Selection Camera', 2500, 120000, 0
);

set local role service_role;

insert into public.rentals (id, customer_id, status, payment_status)
values
  (
    '2a000000-0000-4000-8000-000000000101',
    '2b000000-0000-4000-8000-000000000001',
    'confirmed', 'unpaid'
  ),
  (
    '2a000000-0000-4000-8000-000000000102',
    '2b000000-0000-4000-8000-000000000001',
    'confirmed', 'unpaid'
  ),
  (
    '2a000000-0000-4000-8000-000000000103',
    '2b000000-0000-4000-8000-000000000001',
    'confirmed', 'unpaid'
  );

insert into public.equipment_units (id, equipment_id, serial_number, status)
values
  ('2f000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'SEL-UNIT-1', 'available'),
  ('2f000000-0000-4000-8000-000000000002', '2e000000-0000-4000-8000-000000000001', 'SEL-UNIT-2', 'available'),
  ('2f000000-0000-4000-8000-000000000003', '2e000000-0000-4000-8000-000000000001', 'SEL-UNIT-3', 'maintenance');

-- Baseline, combined overlap demand, disjoint demand, lapsed holds -----------

do $$
declare
  v_equipment constant uuid := '2e000000-0000-4000-8000-000000000001';
  v_result jsonb;
begin
  -- No reservations: both lines see 2 available units (maintenance excluded
  -- from available, included in total) and can be assigned distinct units.
  v_result := public.equipment_selection_availability(
    v_equipment,
    '[
      {"line_index":0,"reserved_from":"2030-01-09 16:00+00","reserved_to":"2030-01-12 16:00+00","quantity":1},
      {"line_index":1,"reserved_from":"2030-01-10 16:00+00","reserved_to":"2030-01-13 16:00+00","quantity":1}
    ]'::jsonb
  );
  if (v_result->>'total')::integer <> 3
     or (v_result->>'feasible')::boolean is not true
     or jsonb_array_length(v_result->'lines') <> 2
     or (v_result->'lines'->0->>'available')::integer <> 2
     or (v_result->'lines'->1->>'available')::integer <> 2 then
    raise exception 'two overlapping lines should fit distinct units (got %)', v_result;
  end if;

  -- Combined demand (2 + 1) passes each individual window (2 available) but
  -- exceeds the two physical available units together.
  v_result := public.equipment_selection_availability(
    v_equipment,
    '[
      {"line_index":0,"reserved_from":"2030-01-09 16:00+00","reserved_to":"2030-01-12 16:00+00","quantity":2},
      {"line_index":1,"reserved_from":"2030-01-10 16:00+00","reserved_to":"2030-01-13 16:00+00","quantity":1}
    ]'::jsonb
  );
  if (v_result->>'feasible')::boolean is not false
     or (v_result->'lines'->0->>'available')::integer <> 2
     or (v_result->'lines'->1->>'available')::integer <> 2 then
    raise exception 'combined demand above available units must be infeasible (got %)', v_result;
  end if;

  -- A single booking cannot reuse one unit across disjoint lines: 3 lines need
  -- 3 distinct units but only 2 are available.
  v_result := public.equipment_selection_availability(
    v_equipment,
    '[
      {"line_index":0,"reserved_from":"2030-02-01 16:00+00","reserved_to":"2030-02-02 16:00+00","quantity":1},
      {"line_index":1,"reserved_from":"2030-02-05 16:00+00","reserved_to":"2030-02-06 16:00+00","quantity":1},
      {"line_index":2,"reserved_from":"2030-02-09 16:00+00","reserved_to":"2030-02-10 16:00+00","quantity":1}
    ]'::jsonb
  );
  if (v_result->>'feasible')::boolean is not false then
    raise exception 'three disjoint lines need three distinct available units (got %)', v_result;
  end if;

  -- A lapsed hold does not block either availability or assignment.
  insert into public.equipment_reservations (
    equipment_unit_id, rental_id,
    reserved_from, reserved_to, status, hold_expires_at
  )
  values (
    '2f000000-0000-4000-8000-000000000002',
    '2a000000-0000-4000-8000-000000000101',
    '2030-01-09 16:00+00', '2030-01-12 16:00+00', 'held', now() - interval '1 minute'
  );

  v_result := public.equipment_selection_availability(
    v_equipment,
    '[
      {"line_index":0,"reserved_from":"2030-01-09 16:00+00","reserved_to":"2030-01-12 16:00+00","quantity":1},
      {"line_index":1,"reserved_from":"2030-01-10 16:00+00","reserved_to":"2030-01-13 16:00+00","quantity":1}
    ]'::jsonb
  );
  if (v_result->>'feasible')::boolean is not true
     or (v_result->'lines'->0->>'available')::integer <> 2 then
    raise exception 'lapsed hold must not block selection availability (got %)', v_result;
  end if;

  delete from public.equipment_reservations
   where rental_id = '2a000000-0000-4000-8000-000000000101';
end $$;

-- Exact assignment catches cases that per-window and intersection counts miss

do $$
declare
  v_equipment constant uuid := '2e000000-0000-4000-8000-000000000001';
  v_result jsonb;
  v_intersection jsonb;
begin
  -- Unit 2 is blocked only in the tails: [Jan 10, Jan 11) and [Jan 13, Jan 14)
  -- in Manila civil days. Unit 1 is free throughout.
  insert into public.equipment_reservations (
    equipment_unit_id, rental_id,
    reserved_from, reserved_to, status, hold_expires_at
  )
  values
    (
      '2f000000-0000-4000-8000-000000000002',
      '2a000000-0000-4000-8000-000000000102',
      '2030-01-09 16:00+00', '2030-01-10 16:00+00', 'confirmed', null
    ),
    (
      '2f000000-0000-4000-8000-000000000002',
      '2a000000-0000-4000-8000-000000000103',
      '2030-01-12 16:00+00', '2030-01-13 16:00+00', 'confirmed', null
    );

  -- Line A sees 1 available (unit 1), line B sees 1 available (unit 1), and
  -- their intersection still has 2 available (both units) - but both lines
  -- can only be assigned unit 1, so the selection is not bookable.
  v_intersection := public.equipment_availability(
    v_equipment,
    '2030-01-10 16:00+00', '2030-01-12 16:00+00'
  );
  if (v_intersection->>'available')::integer <> 2 then
    raise exception 'intersection should look available before assignment check (got %)', v_intersection;
  end if;

  v_result := public.equipment_selection_availability(
    v_equipment,
    '[
      {"line_index":0,"reserved_from":"2030-01-09 16:00+00","reserved_to":"2030-01-12 16:00+00","quantity":1},
      {"line_index":1,"reserved_from":"2030-01-10 16:00+00","reserved_to":"2030-01-13 16:00+00","quantity":1}
    ]'::jsonb
  );
  if (v_result->>'feasible')::boolean is not false
     or (v_result->'lines'->0->>'available')::integer <> 1
     or (v_result->'lines'->1->>'available')::integer <> 1 then
    raise exception 'same-unit tail conflict must be infeasible (got %)', v_result;
  end if;

  delete from public.equipment_reservations
   where rental_id in (
     '2a000000-0000-4000-8000-000000000102',
     '2a000000-0000-4000-8000-000000000103'
   );
end $$;

-- Input validation ------------------------------------------------------------

do $$
declare
  v_equipment constant uuid := '2e000000-0000-4000-8000-000000000001';
begin
  begin
    perform public.equipment_selection_availability(v_equipment, '{}'::jsonb);
    raise exception 'non-array selections must fail';
  exception
    when raise_exception then
      if sqlerrm = 'non-array selections must fail' then raise; end if;
      if sqlerrm <> 'Selection lines must be a JSON array.' then
        raise exception 'unexpected error for non-array selection: %', sqlerrm;
      end if;
  end;

  begin
    perform public.equipment_selection_availability(v_equipment, '[]'::jsonb);
    raise exception 'empty selections must fail';
  exception
    when raise_exception then
      if sqlerrm = 'empty selections must fail' then raise; end if;
      if sqlerrm <> 'Selection must include between 1 and 50 lines.' then
        raise exception 'unexpected error for empty selection: %', sqlerrm;
      end if;
  end;

  begin
    perform public.equipment_selection_availability(
      v_equipment,
      '[{"line_index":0,"reserved_from":"2030-01-10 16:00+00","reserved_to":"2030-01-09 16:00+00","quantity":1}]'::jsonb
    );
    raise exception 'empty reservation windows must fail';
  exception
    when raise_exception then
      if sqlerrm = 'empty reservation windows must fail' then raise; end if;
      if sqlerrm not like 'Each line needs%' then
        raise exception 'unexpected error for empty window: %', sqlerrm;
      end if;
  end;

  begin
    perform public.equipment_selection_availability(
      v_equipment,
      '[
        {"line_index":0,"reserved_from":"2030-01-09 16:00+00","reserved_to":"2030-01-12 16:00+00","quantity":1},
        {"line_index":0,"reserved_from":"2030-01-10 16:00+00","reserved_to":"2030-01-13 16:00+00","quantity":1}
      ]'::jsonb
    );
    raise exception 'duplicate line indexes must fail';
  exception
    when raise_exception then
      if sqlerrm = 'duplicate line indexes must fail' then raise; end if;
      if sqlerrm <> 'Line indexes must be unique.' then
        raise exception 'unexpected error for duplicate line index: %', sqlerrm;
      end if;
  end;
end $$;

-- Grants and aggregate-only access -------------------------------------------

reset role;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"2b000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_result jsonb;
  v_rows bigint;
begin
  v_result := public.equipment_selection_availability(
    '2e000000-0000-4000-8000-000000000001',
    '[{"line_index":0,"reserved_from":"2030-01-09 16:00+00","reserved_to":"2030-01-12 16:00+00","quantity":1}]'::jsonb
  );
  if (v_result->>'total')::integer <> 3
     or (v_result->>'feasible')::boolean is not true then
    raise exception 'customer selection RPC must return aggregate results (got %)', v_result;
  end if;

  select count(*) into v_rows from public.equipment_reservations;
  if v_rows <> 0 then
    raise exception 'customer must still be unable to read reservation rows (got %)', v_rows;
  end if;
end $$;

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform public.equipment_selection_availability(
      '2e000000-0000-4000-8000-000000000001',
      '[{"line_index":0,"reserved_from":"2030-01-09 16:00+00","reserved_to":"2030-01-12 16:00+00","quantity":1}]'::jsonb
    );
    raise exception 'anon must not call equipment_selection_availability';
  exception
    when insufficient_privilege then null;
  end;
end $$;
