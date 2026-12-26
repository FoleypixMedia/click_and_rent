-- Atomic selection reservations: exact unit assignment, all-or-nothing
-- rollback, lapsed-hold cleanup, competing-confirmation rejection, validation,
-- and grants.
--
-- Runs under scripts/test-db.mjs in a rolled-back transaction.

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values (
  '3b000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'atomic-customer@test.local',
  crypt('password-123', gen_salt('bf')), now(),
  '{"role":"customer"}', '{"full_name":"Atomic Customer"}'
);

insert into public.equipment_categories (id, name)
values ('3c000000-0000-4000-8000-000000000001', 'Atomic Gear');

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock
)
values
  (
    '3e000000-0000-4000-8000-000000000001',
    '3c000000-0000-4000-8000-000000000001',
    'Atomic Camera', 2500, 120000, 0
  ),
  (
    '3e000000-0000-4000-8000-000000000002',
    '3c000000-0000-4000-8000-000000000001',
    'Atomic Light', 1200, 50000, 0
  ),
  (
    '3e000000-0000-4000-8000-000000000003',
    '3c000000-0000-4000-8000-000000000001',
    'Archived Atomic Gear', 1000, 10000, 0
  );

set local role service_role;

insert into public.equipment_units (id, equipment_id, serial_number, status)
values
  ('3f000000-0000-4000-8000-000000000001', '3e000000-0000-4000-8000-000000000001', 'ATOMIC-CAM-1', 'available'),
  ('3f000000-0000-4000-8000-000000000002', '3e000000-0000-4000-8000-000000000001', 'ATOMIC-CAM-2', 'available'),
  ('3f000000-0000-4000-8000-000000000003', '3e000000-0000-4000-8000-000000000001', 'ATOMIC-CAM-3', 'available'),
  ('3f000000-0000-4000-8000-000000000004', '3e000000-0000-4000-8000-000000000001', 'ATOMIC-CAM-4', 'maintenance'),
  ('3f000000-0000-4000-8000-000000000005', '3e000000-0000-4000-8000-000000000002', 'ATOMIC-LIGHT-1', 'available'),
  ('3f000000-0000-4000-8000-000000000006', '3e000000-0000-4000-8000-000000000003', 'ATOMIC-ARCHIVED-1', 'available');

update public.equipment
   set archived = true
 where id = '3e000000-0000-4000-8000-000000000003';

-- Input and target validation -------------------------------------------------

do $$
declare
  v_camera constant uuid := '3e000000-0000-4000-8000-000000000001';
  v_archived constant uuid := '3e000000-0000-4000-8000-000000000003';
  v_unknown constant uuid := '3e000000-0000-4000-8000-000000000099';
  v_camera_line jsonb := jsonb_build_array(
    jsonb_build_object(
      'equipment_id', v_camera,
      'reserved_from', '2030-03-01 09:00+00',
      'reserved_to', '2030-03-03 09:00+00',
      'quantity', 1
    )
  );
  v_many_lines jsonb;
  v_cases jsonb;
  v_case jsonb;
  v_actual text;
  v_failed boolean;
begin
  select jsonb_agg(
    jsonb_build_object(
      'equipment_id', v_camera,
      'reserved_from', '2030-03-01 09:00+00',
      'reserved_to', '2030-03-03 09:00+00',
      'quantity', 1
    )
  )
    into v_many_lines
    from generate_series(1, 51);

  v_cases := jsonb_build_array(
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'walk_in', '3a000000-0000-4000-8000-000000000099', v_camera_line::text
      ),
      'error', 'Source type must be rental or service_booking.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', null, v_camera_line::text
      ),
      'error', 'Source id is required.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', '3a000000-0000-4000-8000-000000000099', '{}'
      ),
      'error', 'Selection lines must be a JSON array.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', '3a000000-0000-4000-8000-000000000099', '[]'
      ),
      'error', 'Selection must include between 1 and 50 lines.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', '3a000000-0000-4000-8000-000000000099', v_many_lines::text
      ),
      'error', 'Selection must include between 1 and 50 lines.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', '3a000000-0000-4000-8000-000000000099',
        jsonb_build_array(
          jsonb_build_object(
            'reserved_from', '2030-03-01 09:00+00',
            'reserved_to', '2030-03-03 09:00+00',
            'quantity', 1
          )
        )::text
      ),
      'error', 'Each line needs an equipment id, quantity between 1 and 99, and a non-empty reservation window.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', '3a000000-0000-4000-8000-000000000099',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera,
            'reserved_from', '2030-03-01 09:00+00',
            'reserved_to', '2030-03-03 09:00+00',
            'quantity', 0
          )
        )::text
      ),
      'error', 'Each line needs an equipment id, quantity between 1 and 99, and a non-empty reservation window.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', '3a000000-0000-4000-8000-000000000099',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera,
            'reserved_from', '2030-03-01 09:00+00',
            'reserved_to', '2030-03-03 09:00+00',
            'quantity', 100
          )
        )::text
      ),
      'error', 'Each line needs an equipment id, quantity between 1 and 99, and a non-empty reservation window.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() + interval ''1 hour'')',
        'rental', '3a000000-0000-4000-8000-000000000099',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera,
            'reserved_from', '2030-03-03 09:00+00',
            'reserved_to', '2030-03-01 09:00+00',
            'quantity', 1
          )
        )::text
      ),
      'error', 'Each line needs an equipment id, quantity between 1 and 99, and a non-empty reservation window.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, null)',
        'rental', '3a000000-0000-4000-8000-000000000099', v_camera_line::text
      ),
      'error', 'Hold expiry must be in the future.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.hold_equipment_selection(%L, %L, %L::jsonb, now() - interval ''1 minute'')',
        'rental', '3a000000-0000-4000-8000-000000000099', v_camera_line::text
      ),
      'error', 'Hold expiry must be in the future.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.confirm_equipment_selection(%L, %L, %L::jsonb)',
        'rental', '3a000000-0000-4000-8000-000000000099',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_archived,
            'reserved_from', '2030-03-01 09:00+00',
            'reserved_to', '2030-03-03 09:00+00',
            'quantity', 1
          )
        )::text
      ),
      'error', 'Equipment not found or archived.'
    ),
    jsonb_build_object(
      'sql', format(
        'select public.confirm_equipment_selection(%L, %L, %L::jsonb)',
        'rental', '3a000000-0000-4000-8000-000000000099',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_unknown,
            'reserved_from', '2030-03-01 09:00+00',
            'reserved_to', '2030-03-03 09:00+00',
            'quantity', 1
          )
        )::text
      ),
      'error', 'Equipment not found or archived.'
    )
  );

  for v_case in select value from jsonb_array_elements(v_cases) loop
    v_failed := false;
    v_actual := null;
    begin
      execute v_case->>'sql';
    exception
      when others then
        v_actual := sqlerrm;
        v_failed := true;
    end;

    if not v_failed then
      raise exception 'expected error "%" but statement succeeded: %',
        v_case->>'error', v_case->>'sql';
    end if;
    if v_actual <> v_case->>'error' then
      raise exception 'expected error "%", got "%" for %',
        v_case->>'error', v_actual, v_case->>'sql';
    end if;
  end loop;
end $$;

-- Exact matching across overlapping lines, then confirm/release --------------

do $$
declare
  v_camera constant uuid := '3e000000-0000-4000-8000-000000000001';
  v_unit_1 constant uuid := '3f000000-0000-4000-8000-000000000001';
  v_unit_2 constant uuid := '3f000000-0000-4000-8000-000000000002';
  v_unit_3 constant uuid := '3f000000-0000-4000-8000-000000000003';
  v_fixture_source constant uuid := '3a000000-0000-4000-8000-000000000010';
  v_hold_source constant uuid := '3a000000-0000-4000-8000-000000000011';
  v_holds jsonb;
  v_rows jsonb;
  v_b_unit uuid;
  v_distinct_units integer;
begin
  -- Block units 2 and 3 in the second line's tail: line A can use any unit,
  -- but line B can only use unit 1. Naive first-fit would give unit 1 to A and
  -- then fail B; exact matching must move A to another unit.
  insert into public.equipment_reservations (
    equipment_unit_id, source_type, source_id,
    reserved_from, reserved_to, status, hold_expires_at
  )
  values
    (
      v_unit_2, 'rental', v_fixture_source,
      '2030-03-03 09:00+00', '2030-03-04 09:00+00', 'confirmed', null
    ),
    (
      v_unit_3, 'rental', v_fixture_source,
      '2030-03-03 09:00+00', '2030-03-04 09:00+00', 'confirmed', null
    );

  v_holds := public.hold_equipment_selection(
    'rental',
    v_hold_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera,
        'reserved_from', '2030-03-01 09:00+00',
        'reserved_to', '2030-03-03 09:00+00',
        'quantity', 1
      ),
      jsonb_build_object(
        'equipment_id', v_camera,
        'reserved_from', '2030-03-02 09:00+00',
        'reserved_to', '2030-03-04 09:00+00',
        'quantity', 1
      )
    ),
    now() + interval '1 hour'
  );

  if jsonb_typeof(v_holds) <> 'array' or jsonb_array_length(v_holds) <> 2 then
    raise exception 'holding a two-line selection must return two rows (got %)', v_holds;
  end if;
  if exists (
    select 1
      from jsonb_array_elements(v_holds) e
     where e->>'status' <> 'held'
        or e->>'source_type' <> 'rental'
        or e->>'source_id' <> v_hold_source::text
        or nullif(e->>'hold_expires_at', '') is null
  ) then
    raise exception 'held selection rows must carry source, status, and expiry (got %)', v_holds;
  end if;

  select count(distinct (e->>'equipment_unit_id')::uuid)
    into v_distinct_units
    from jsonb_array_elements(v_holds) e;
  if v_distinct_units <> 2 then
    raise exception 'a quantity selection must allocate distinct units (got %)', v_holds;
  end if;

  select (e->>'equipment_unit_id')::uuid
    into v_b_unit
    from jsonb_array_elements(v_holds) e
   where (e->>'reserved_from')::timestamptz = '2030-03-02 09:00+00'::timestamptz
     and (e->>'reserved_to')::timestamptz = '2030-03-04 09:00+00'::timestamptz;
  if v_b_unit is distinct from v_unit_1 then
    raise exception 'exact matching must reserve unit 1 for the constrained line (got %)',
      v_b_unit;
  end if;

  v_rows := public.confirm_equipment_reservations('rental', v_hold_source);
  if jsonb_array_length(v_rows) <> 2
     or exists (
       select 1
         from jsonb_array_elements(v_rows) e
        where e->>'status' <> 'confirmed'
           or e->>'hold_expires_at' is not null
     ) then
    raise exception 'selection holds must confirm through the existing lifecycle (got %)', v_rows;
  end if;

  perform public.release_equipment_reservations('rental', v_hold_source, 'cancelled');
  perform public.release_equipment_reservations('rental', v_fixture_source, 'cancelled');
end $$;

-- A single booking cannot reuse one unit across disjoint lines -----------------

do $$
declare
  v_camera constant uuid := '3e000000-0000-4000-8000-000000000001';
  v_source constant uuid := '3a000000-0000-4000-8000-000000000012';
  v_holds jsonb;
  v_distinct_units integer;
begin
  v_holds := public.hold_equipment_selection(
    'rental',
    v_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera,
        'reserved_from', '2030-04-01 09:00+00',
        'reserved_to', '2030-04-02 09:00+00',
        'quantity', 1
      ),
      jsonb_build_object(
        'equipment_id', v_camera,
        'reserved_from', '2030-04-05 09:00+00',
        'reserved_to', '2030-04-06 09:00+00',
        'quantity', 1
      )
    ),
    now() + interval '1 hour'
  );

  if jsonb_array_length(v_holds) <> 2 then
    raise exception 'disjoint selection lines must reserve two rows (got %)', v_holds;
  end if;

  select count(distinct (e->>'equipment_unit_id')::uuid)
    into v_distinct_units
    from jsonb_array_elements(v_holds) e;
  if v_distinct_units <> 2 then
    raise exception 'disjoint selection lines must still allocate distinct units (got %)', v_holds;
  end if;

  perform public.release_equipment_reservations('rental', v_source, 'cancelled');
end $$;

-- Multi-equipment selection and all-or-nothing failure -------------------------

do $$
declare
  v_camera constant uuid := '3e000000-0000-4000-8000-000000000001';
  v_light constant uuid := '3e000000-0000-4000-8000-000000000002';
  v_light_unit constant uuid := '3f000000-0000-4000-8000-000000000005';
  v_multi_source constant uuid := '3a000000-0000-4000-8000-000000000013';
  v_fail_source constant uuid := '3a000000-0000-4000-8000-000000000014';
  v_joint_source constant uuid := '3a000000-0000-4000-8000-000000000015';
  v_holds jsonb;
  v_rows bigint;
begin
  v_holds := public.hold_equipment_selection(
    'rental',
    v_multi_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera,
        'reserved_from', '2030-04-10 09:00+00',
        'reserved_to', '2030-04-12 09:00+00',
        'quantity', 1
      ),
      jsonb_build_object(
        'equipment_id', v_light,
        'reserved_from', '2030-04-11 09:00+00',
        'reserved_to', '2030-04-13 09:00+00',
        'quantity', 1
      )
    ),
    now() + interval '1 hour'
  );

  if jsonb_array_length(v_holds) <> 2
     or not exists (
       select 1
         from jsonb_array_elements(v_holds) e
        where e->>'equipment_unit_id' = v_light_unit::text
     ) then
    raise exception 'multi-equipment selection must reserve one row per equipment (got %)', v_holds;
  end if;

  -- Each assigned unit must keep its own selection line's reservation window.
  if exists (
    select 1
      from jsonb_array_elements(v_holds) e
     where not (
       (
         e->>'equipment_unit_id' = v_light_unit::text
         and (e->>'reserved_from')::timestamptz = '2030-04-11 09:00+00'::timestamptz
         and (e->>'reserved_to')::timestamptz = '2030-04-13 09:00+00'::timestamptz
       )
       or (
         e->>'equipment_unit_id' <> v_light_unit::text
         and (e->>'reserved_from')::timestamptz = '2030-04-10 09:00+00'::timestamptz
         and (e->>'reserved_to')::timestamptz = '2030-04-12 09:00+00'::timestamptz
       )
     )
  ) then
    raise exception 'multi-equipment selection rows must keep their line windows (got %)', v_holds;
  end if;

  perform public.release_equipment_reservations('rental', v_multi_source, 'cancelled');

  -- First line is feasible, second equipment line asks for 2 units but only
  -- 1 is available; the whole call must roll back and leave no reservation.
  begin
    perform public.confirm_equipment_selection(
      'rental',
      v_fail_source,
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_camera,
          'reserved_from', '2030-04-20 09:00+00',
          'reserved_to', '2030-04-22 09:00+00',
          'quantity', 1
        ),
        jsonb_build_object(
          'equipment_id', v_light,
          'reserved_from', '2030-04-20 09:00+00',
          'reserved_to', '2030-04-22 09:00+00',
          'quantity', 2
        )
      )
    );
    raise exception 'over-demanding one selection line must fail';
  exception
    when raise_exception then
      if sqlerrm = 'over-demanding one selection line must fail' then raise; end if;
      if sqlerrm <> 'One or more selected units are no longer available for those dates.' then
        raise exception 'unexpected error for over-demanding selection: %', sqlerrm;
      end if;
  end;

  select count(*) into v_rows
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = v_fail_source;
  if v_rows <> 0 then
    raise exception 'failed selection must not leave partial reservations (got % rows)', v_rows;
  end if;

  -- Two overlapping lines each see the one available light unit, but they
  -- cannot both be assigned it together.
  begin
    perform public.hold_equipment_selection(
      'rental',
      v_joint_source,
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_light,
          'reserved_from', '2030-04-25 09:00+00',
          'reserved_to', '2030-04-27 09:00+00',
          'quantity', 1
        ),
        jsonb_build_object(
          'equipment_id', v_light,
          'reserved_from', '2030-04-26 09:00+00',
          'reserved_to', '2030-04-28 09:00+00',
          'quantity', 1
        )
      ),
      now() + interval '1 hour'
    );
    raise exception 'jointly infeasible selection must fail';
  exception
    when raise_exception then
      if sqlerrm = 'jointly infeasible selection must fail' then raise; end if;
      if sqlerrm <> 'One or more selected units are no longer available for those dates.' then
        raise exception 'unexpected error for jointly infeasible selection: %', sqlerrm;
      end if;
  end;

  select count(*) into v_rows
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = v_joint_source;
  if v_rows <> 0 then
    raise exception 'infeasible selection must not leave reservations (got % rows)', v_rows;
  end if;
end $$;

-- Duplicate active source, lapsed holds, and competing confirmations -----------

do $$
declare
  v_camera constant uuid := '3e000000-0000-4000-8000-000000000001';
  v_light constant uuid := '3e000000-0000-4000-8000-000000000002';
  v_duplicate_source constant uuid := '3a000000-0000-4000-8000-000000000016';
  v_other_lapsed_source constant uuid := '3a000000-0000-4000-8000-000000000022';
  v_lapsed_source constant uuid := '3a000000-0000-4000-8000-000000000017';
  v_takeover_source constant uuid := '3a000000-0000-4000-8000-000000000018';
  v_winner_source constant uuid := '3a000000-0000-4000-8000-000000000019';
  v_loser_source constant uuid := '3a000000-0000-4000-8000-000000000020';
  v_hold_loser_source constant uuid := '3a000000-0000-4000-8000-000000000021';
  v_rows jsonb;
  v_status text;
  v_other_status text;
  v_expiry timestamptz;
  v_count bigint;
begin
  perform public.hold_equipment_selection(
    'rental',
    v_duplicate_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light,
        'reserved_from', '2030-05-01 09:00+00',
        'reserved_to', '2030-05-02 09:00+00',
        'quantity', 1
      )
    ),
    now() + interval '1 hour'
  );

  begin
    perform public.hold_equipment_selection(
      'rental',
      v_duplicate_source,
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_camera,
          'reserved_from', '2030-05-01 09:00+00',
          'reserved_to', '2030-05-02 09:00+00',
          'quantity', 1
        )
      ),
      now() + interval '1 hour'
    );
    raise exception 'a source with active reservations must not reserve again';
  exception
    when raise_exception then
      if sqlerrm = 'a source with active reservations must not reserve again' then raise; end if;
      if sqlerrm <> 'This booking already has active reservations.' then
        raise exception 'unexpected error for duplicate active source: %', sqlerrm;
      end if;
  end;

  select count(*) into v_count
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = v_duplicate_source;
  if v_count <> 1 then
    raise exception 'duplicate source must not add reservations (got %)', v_count;
  end if;

  perform public.release_equipment_reservations('rental', v_duplicate_source, 'cancelled');

  -- A lapsed hold owned by the same source on another model must also be
  -- cleaned instead of blocking the booking's new selection.
  perform public.hold_equipment_selection(
    'rental',
    v_other_lapsed_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera,
        'reserved_from', '2030-05-10 09:00+00',
        'reserved_to', '2030-05-11 09:00+00',
        'quantity', 1
      )
    ),
    now() + interval '1 hour'
  );

  update public.equipment_reservations
     set hold_expires_at = now() - interval '1 minute'
   where source_type = 'rental'
     and source_id = v_other_lapsed_source;

  v_rows := public.hold_equipment_selection(
    'rental',
    v_other_lapsed_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light,
        'reserved_from', '2030-05-10 09:00+00',
        'reserved_to', '2030-05-11 09:00+00',
        'quantity', 1
      )
    ),
    now() + interval '1 hour'
  );
  if jsonb_array_length(v_rows) <> 1
     or v_rows->0->>'status' <> 'held'
     or v_rows->0->>'equipment_unit_id' <> '3f000000-0000-4000-8000-000000000005' then
    raise exception 'lapsed hold on another model must not block a new selection (got %)', v_rows;
  end if;

  select r.status, r.hold_expires_at into v_other_status, v_expiry
    from public.equipment_reservations r
    join public.equipment_units u on u.id = r.equipment_unit_id
   where r.source_type = 'rental'
     and r.source_id = v_other_lapsed_source
     and u.equipment_id = v_camera;
  if v_other_status <> 'expired' or v_expiry is not null then
    raise exception 'lapsed cross-model hold must be marked expired and clear expiry (got % / %)',
      v_other_status, v_expiry;
  end if;

  perform public.release_equipment_reservations('rental', v_other_lapsed_source, 'cancelled');

  -- A lapsed hold is cleaned up before allocation, so a new confirmation can
  -- take the freed unit for the same window.
  perform public.hold_equipment_selection(
    'rental',
    v_lapsed_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light,
        'reserved_from', '2030-06-01 09:00+00',
        'reserved_to', '2030-06-02 09:00+00',
        'quantity', 1
      )
    ),
    now() + interval '1 hour'
  );

  update public.equipment_reservations
     set hold_expires_at = now() - interval '1 minute'
   where source_type = 'rental'
     and source_id = v_lapsed_source;

  v_rows := public.confirm_equipment_selection(
    'rental',
    v_takeover_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light,
        'reserved_from', '2030-06-01 09:00+00',
        'reserved_to', '2030-06-02 09:00+00',
        'quantity', 1
      )
    )
  );

  if jsonb_array_length(v_rows) <> 1
     or v_rows->0->>'status' <> 'confirmed'
     or nullif(v_rows->0->>'hold_expires_at', '') is not null then
    raise exception 'takeover confirmation must create one confirmed row (got %)', v_rows;
  end if;

  select status, hold_expires_at into v_status, v_expiry
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = v_lapsed_source;
  if v_status <> 'expired' or v_expiry is not null then
    raise exception 'lapsed hold must be marked expired and clear expiry (got % / %)',
      v_status, v_expiry;
  end if;

  perform public.release_equipment_reservations('rental', v_takeover_source, 'cancelled');

  -- Competing confirmations for the last light unit: only one can claim it.
  v_rows := public.confirm_equipment_selection(
    'rental',
    v_winner_source,
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light,
        'reserved_from', '2030-07-01 09:00+00',
        'reserved_to', '2030-07-02 09:00+00',
        'quantity', 1
      )
    )
  );
  if jsonb_array_length(v_rows) <> 1 or v_rows->0->>'status' <> 'confirmed' then
    raise exception 'first confirmation must claim the unit (got %)', v_rows;
  end if;

  begin
    perform public.confirm_equipment_selection(
      'rental',
      v_loser_source,
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_light,
          'reserved_from', '2030-07-01 09:00+00',
          'reserved_to', '2030-07-02 09:00+00',
          'quantity', 1
        )
      )
    );
    raise exception 'a competing confirmation must fail';
  exception
    when raise_exception then
      if sqlerrm = 'a competing confirmation must fail' then raise; end if;
      if sqlerrm <> 'One or more selected units are no longer available for those dates.' then
        raise exception 'unexpected error for competing confirmation: %', sqlerrm;
      end if;
  end;

  begin
    perform public.hold_equipment_selection(
      'rental',
      v_hold_loser_source,
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_light,
          'reserved_from', '2030-07-01 09:00+00',
          'reserved_to', '2030-07-02 09:00+00',
          'quantity', 1
        )
      ),
      now() + interval '1 hour'
    );
    raise exception 'a competing hold must fail after confirmation';
  exception
    when raise_exception then
      if sqlerrm = 'a competing hold must fail after confirmation' then raise; end if;
      if sqlerrm <> 'One or more selected units are no longer available for those dates.' then
        raise exception 'unexpected error for competing hold: %', sqlerrm;
      end if;
  end;

  select count(*) into v_count
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id in (v_loser_source, v_hold_loser_source);
  if v_count <> 0 then
    raise exception 'failed competitors must not create reservations (got %)', v_count;
  end if;

  select count(*) into v_count
    from public.equipment_reservations
   where source_type = 'rental'
     and source_id = v_winner_source
     and status = 'confirmed';
  if v_count <> 1 then
    raise exception 'winner must keep exactly one confirmed reservation (got %)', v_count;
  end if;
end $$;

-- Grants and aggregate-only customer access -----------------------------------

reset role;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"3b000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_camera constant uuid := '3e000000-0000-4000-8000-000000000001';
  v_light constant uuid := '3e000000-0000-4000-8000-000000000002';
  v_source constant uuid := '3a000000-0000-4000-8000-000000000030';
  v_result jsonb;
  v_keys text[];
  v_rows bigint;
  v_lines jsonb := jsonb_build_array(
    jsonb_build_object(
      'equipment_id', v_camera,
      'reserved_from', '2030-08-01 09:00+00',
      'reserved_to', '2030-08-02 09:00+00',
      'quantity', 1
    )
  );
begin
  v_result := public.equipment_selection_availability(
    v_camera,
    '[{"line_index":0,"reserved_from":"2030-08-01 09:00+00","reserved_to":"2030-08-02 09:00+00","quantity":1}]'::jsonb
  );
  if (v_result->>'total')::integer <> 4
     or (v_result->>'feasible')::boolean is not true
     or (v_result->'lines'->0->>'available')::integer <> 3 then
    raise exception 'customer selection availability must stay aggregate (got %)', v_result;
  end if;

  select array_agg(k order by k)
    into v_keys
    from jsonb_object_keys(v_result->'lines'->0) k;
  if v_keys <> array['available', 'index'] then
    raise exception 'selection availability must not leak unit ids (got keys %, payload %)',
      v_keys, v_result;
  end if;

  select count(*) into v_rows from public.equipment_reservations;
  if v_rows <> 0 then
    raise exception 'customer must not read reservation rows (got % rows)', v_rows;
  end if;

  begin
    perform public.hold_equipment_selection(
      'rental', v_source, v_lines, now() + interval '1 hour'
    );
    raise exception 'customer must not call hold_equipment_selection';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.confirm_equipment_selection('rental', v_source, v_lines);
    raise exception 'customer must not call confirm_equipment_selection';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.hold_equipment_selection(
      'rental', v_source,
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_light,
          'reserved_from', '2030-08-01 09:00+00',
          'reserved_to', '2030-08-02 09:00+00',
          'quantity', 1
        )
      ),
      now() + interval '1 hour'
    );
    raise exception 'customer must not call hold_equipment_selection for other equipment';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.equipment_selection_allocation(
      v_camera,
      '[{"line_index":0,"reserved_from":"2030-08-01 09:00+00","reserved_to":"2030-08-02 09:00+00","quantity":1}]'::jsonb
    );
    raise exception 'customer must not call internal allocation helper';
  exception
    when insufficient_privilege then null;
  end;
end $$;

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  v_camera constant uuid := '3e000000-0000-4000-8000-000000000001';
  v_source constant uuid := '3a000000-0000-4000-8000-000000000031';
  v_lines jsonb := jsonb_build_array(
    jsonb_build_object(
      'equipment_id', v_camera,
      'reserved_from', '2030-08-01 09:00+00',
      'reserved_to', '2030-08-02 09:00+00',
      'quantity', 1
    )
  );
begin
  begin
    perform public.hold_equipment_selection(
      'rental', v_source, v_lines, now() + interval '1 hour'
    );
    raise exception 'anon must not call hold_equipment_selection';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.confirm_equipment_selection('rental', v_source, v_lines);
    raise exception 'anon must not call confirm_equipment_selection';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.equipment_selection_allocation(
      v_camera,
      '[{"line_index":0,"reserved_from":"2030-08-01 09:00+00","reserved_to":"2030-08-02 09:00+00","quantity":1}]'::jsonb
    );
    raise exception 'anon must not call internal allocation helper';
  exception
    when insufficient_privilege then null;
  end;
end $$;

reset role;
