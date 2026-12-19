-- Physical equipment units: serial identifiers, lifecycle logging, derived
-- stock, and access rules.
--
-- Runs with `npm run test:db`, which needs TEST_DATABASE_URL. The runner wraps
-- this file in a transaction and rolls it back. Each check raises with a
-- readable message so a failure points at the rule that broke.

-- Fixtures -------------------------------------------------------------------

-- An admin (role supplied in app_metadata, honoured by handle_new_auth_user)
-- and a regular customer.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values
  (
    '0a000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'unit-admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"admin"}', '{"full_name":"Unit Admin"}'
  ),
  (
    '0a000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'unit-customer@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Unit Customer"}'
  );

insert into public.equipment_categories (id, name)
values ('0c000000-0000-4000-8000-000000000001', 'Cameras');

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock
)
values
  (
    '0e000000-0000-4000-8000-000000000001',
    '0c000000-0000-4000-8000-000000000001',
    'Sony A7 IV', 2500, 120000, 0
  ),
  (
    '0e000000-0000-4000-8000-000000000002',
    '0c000000-0000-4000-8000-000000000001',
    'Canon R6', 2000, 90000, 0
  );

-- Functional behaviour (service role, the only role allowed to write) --------

set local role service_role;

-- Schema shape: serials live on units only, asset tags and bulk seeding are
-- gone, a unit defaults to available, and the trigger logs a registration
-- event with no actor context as "System".
do $$
declare
  v_unit public.equipment_units;
  v_event public.equipment_unit_events;
  v_stock integer;
begin
  if exists (
    select 1
      from pg_catalog.pg_attribute a
     where a.attrelid = 'public.equipment'::regclass
       and a.attname = 'serial_number'
       and not a.attisdropped
  ) then
    raise exception 'equipment.serial_number must be dropped';
  end if;

  if exists (
    select 1
      from pg_catalog.pg_attribute a
     where a.attrelid = 'public.equipment_units'::regclass
       and a.attname = 'asset_tag'
       and not a.attisdropped
  ) then
    raise exception 'equipment_units.asset_tag must not exist';
  end if;

  if to_regclass('public.equipment_unit_asset_tag_seq') is not null then
    raise exception 'the asset tag sequence must not exist';
  end if;

  if to_regprocedure('public.register_equipment_units(uuid, integer, uuid, text)') is not null then
    raise exception 'register_equipment_units must not exist';
  end if;

  insert into public.equipment_units (equipment_id, serial_number)
  values ('0e000000-0000-4000-8000-000000000001', 'SN-100')
  returning * into v_unit;

  if v_unit.serial_number is distinct from 'SN-100' then
    raise exception 'a unit stores its serial number (got %)', v_unit.serial_number;
  end if;

  if v_unit.status is distinct from 'available' then
    raise exception 'a new unit defaults to available (got %)', v_unit.status;
  end if;

  select * into v_event
    from public.equipment_unit_events
   where unit_id = v_unit.id;
  if not found then
    raise exception 'registering a unit writes a lifecycle event';
  end if;
  if v_event.from_status is not null or v_event.to_status <> 'available' then
    raise exception 'the registration event goes null -> available (got % -> %)',
      v_event.from_status, v_event.to_status;
  end if;
  if v_event.actor_id is not null or v_event.actor_name <> 'System' then
    raise exception 'a write with no actor context logs as System (got % / %)',
      v_event.actor_id, v_event.actor_name;
  end if;

  select stock into v_stock
    from public.equipment
   where id = '0e000000-0000-4000-8000-000000000001';
  if v_stock <> 1 then
    raise exception 'equipment.stock tracks available units (expected 1, got %)', v_stock;
  end if;
end $$;

-- Serial numbers are required, non-blank, at most 100 characters, and unique.
do $$
begin
  begin
    insert into public.equipment_units (equipment_id, serial_number)
    values ('0e000000-0000-4000-8000-000000000001', null);
    raise exception 'a unit without a serial must fail';
  exception
    when not_null_violation then null;
  end;

  begin
    insert into public.equipment_units (equipment_id, serial_number)
    values ('0e000000-0000-4000-8000-000000000001', '');
    raise exception 'an empty serial must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.equipment_units (equipment_id, serial_number)
    values ('0e000000-0000-4000-8000-000000000001', '   ');
    raise exception 'a blank serial must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.equipment_units (equipment_id, serial_number)
    values ('0e000000-0000-4000-8000-000000000001', repeat('S', 101));
    raise exception 'a serial over 100 characters must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.equipment_units (equipment_id, serial_number)
    values ('0e000000-0000-4000-8000-000000000001', 'SN-100');
    raise exception 'a duplicate serial must fail';
  exception
    when unique_violation then null;
  end;
end $$;

-- register_equipment_unit trims the serial, returns the unit, logs the admin
-- actor, and bumps stock. Blank, oversized, duplicate, and unknown-equipment
-- requests are rejected.
do $$
declare
  v jsonb;
  v_unit_id uuid;
  v_event public.equipment_unit_events;
  v_stock integer;
begin
  v := public.register_equipment_unit(
    '0e000000-0000-4000-8000-000000000001',
    '  SN-200  ',
    '0a000000-0000-4000-8000-000000000001',
    'Unit Admin'
  );
  v_unit_id := (v->>'id')::uuid;

  if v->>'serial_number' is distinct from 'SN-200' then
    raise exception 'register_equipment_unit trims the serial (got %)', v->>'serial_number';
  end if;
  if v->>'status' is distinct from 'available' then
    raise exception 'register_equipment_unit starts available (got %)', v->>'status';
  end if;
  if v ? 'asset_tag' then
    raise exception 'register_equipment_unit no longer returns an asset tag';
  end if;

  select * into v_event
    from public.equipment_unit_events
   where unit_id = v_unit_id;
  if v_event.actor_id is distinct from '0a000000-0000-4000-8000-000000000001'::uuid
     or v_event.actor_name is distinct from 'Unit Admin' then
    raise exception 'the registration event records the acting admin (got % / %)',
      v_event.actor_id, v_event.actor_name;
  end if;
  if v_event.from_status is not null or v_event.to_status <> 'available' then
    raise exception 'the RPC registration event goes null -> available (got % -> %)',
      v_event.from_status, v_event.to_status;
  end if;

  select stock into v_stock
    from public.equipment
   where id = '0e000000-0000-4000-8000-000000000001';
  if v_stock <> 2 then
    raise exception 'registering a unit increments equipment.stock (expected 2, got %)', v_stock;
  end if;

  begin
    perform public.register_equipment_unit(
      '0e000000-0000-4000-8000-000000000001',
      'SN-200',
      '0a000000-0000-4000-8000-000000000001',
      'Unit Admin'
    );
    raise exception 'a serial number must be unique across units';
  exception
    when unique_violation then null;
  end;

  begin
    perform public.register_equipment_unit(
      '0e000000-0000-4000-8000-000000000001',
      '   ',
      '0a000000-0000-4000-8000-000000000001',
      'Unit Admin'
    );
    raise exception 'a blank serial must be rejected by the RPC';
  exception
    when raise_exception then
      if sqlerrm = 'a blank serial must be rejected by the RPC' then
        raise;
      end if;
      if sqlerrm <> 'Serial number is required.' then
        raise exception 'unexpected message for blank serial: %', sqlerrm;
      end if;
  end;

  begin
    perform public.register_equipment_unit(
      '0e000000-0000-4000-8000-000000000001',
      null,
      '0a000000-0000-4000-8000-000000000001',
      'Unit Admin'
    );
    raise exception 'a null serial must be rejected by the RPC';
  exception
    when raise_exception then
      if sqlerrm = 'a null serial must be rejected by the RPC' then
        raise;
      end if;
      if sqlerrm <> 'Serial number is required.' then
        raise exception 'unexpected message for null serial: %', sqlerrm;
      end if;
  end;

  begin
    perform public.register_equipment_unit(
      '0e000000-0000-4000-8000-000000000001',
      repeat('S', 101),
      '0a000000-0000-4000-8000-000000000001',
      'Unit Admin'
    );
    raise exception 'an oversized serial must be rejected by the RPC';
  exception
    when raise_exception then
      if sqlerrm = 'an oversized serial must be rejected by the RPC' then
        raise;
      end if;
      if sqlerrm <> 'Serial number must be 100 characters or fewer.' then
        raise exception 'unexpected message for oversized serial: %', sqlerrm;
      end if;
  end;

  begin
    perform public.register_equipment_unit(
      '0e000000-0000-4000-8000-000000000099',
      'SN-999',
      '0a000000-0000-4000-8000-000000000001',
      'Unit Admin'
    );
    raise exception 'an unknown equipment record must be rejected';
  exception
    when foreign_key_violation then null;
  end;
end $$;

-- Status changes are logged with from → to, note, and actor; stock follows
-- the number of available units, including the rented status.
do $$
declare
  v jsonb;
  v_unit_id uuid;
  v_event public.equipment_unit_events;
  v_status text;
  v_stock integer;
  v_events bigint;
begin
  v := public.register_equipment_unit(
    '0e000000-0000-4000-8000-000000000002',
    'SN-300',
    '0a000000-0000-4000-8000-000000000001',
    'Unit Admin'
  );
  v_unit_id := (v->>'id')::uuid;

  perform public.change_equipment_unit_status(
    v_unit_id, 'maintenance', '  Sensor cleaning  ',
    '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
  );

  select status into v_status from public.equipment_units where id = v_unit_id;
  if v_status <> 'maintenance' then
    raise exception 'changing status updates the unit (got %)', v_status;
  end if;

  select * into v_event
    from public.equipment_unit_events
   where unit_id = v_unit_id
     and to_status = 'maintenance';
  if not found then
    raise exception 'a status change writes a lifecycle event';
  end if;
  if v_event.from_status is distinct from 'available' then
    raise exception 'the event records the previous status (got %)', v_event.from_status;
  end if;
  if v_event.note is distinct from 'Sensor cleaning' then
    raise exception 'the event records the trimmed note (got %)', v_event.note;
  end if;
  if v_event.actor_name is distinct from 'Unit Admin'
     or v_event.actor_id is distinct from '0a000000-0000-4000-8000-000000000001'::uuid then
    raise exception 'the event records the acting admin (got % / %)',
      v_event.actor_id, v_event.actor_name;
  end if;

  select stock into v_stock
    from public.equipment
   where id = '0e000000-0000-4000-8000-000000000002';
  if v_stock <> 0 then
    raise exception 'moving one unit out of available drops stock to 0 (got %)', v_stock;
  end if;

  -- maintenance -> damaged -> retired -> rented all stay unavailable.
  perform public.change_equipment_unit_status(
    v_unit_id, 'damaged', null,
    '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
  );
  perform public.change_equipment_unit_status(
    v_unit_id, 'retired', null,
    '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
  );
  perform public.change_equipment_unit_status(
    v_unit_id, 'rented', null,
    '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
  );

  select stock into v_stock
    from public.equipment
   where id = '0e000000-0000-4000-8000-000000000002';
  if v_stock <> 0 then
    raise exception 'damaged, retired, and rented units stay out of stock (got %)', v_stock;
  end if;

  select * into v_event
    from public.equipment_unit_events
   where unit_id = v_unit_id
     and from_status = 'retired'
     and to_status = 'rented';
  if not found then
    raise exception 'a rented transition is logged';
  end if;

  -- Back to available restores stock.
  perform public.change_equipment_unit_status(
    v_unit_id, 'available', null,
    '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
  );
  select stock into v_stock
    from public.equipment
   where id = '0e000000-0000-4000-8000-000000000002';
  if v_stock <> 1 then
    raise exception 'returning a unit to available restores stock to 1 (got %)', v_stock;
  end if;

  select count(*) into v_events
    from public.equipment_unit_events
   where unit_id = v_unit_id;
  if v_events <> 6 then
    raise exception 'registration plus five transitions logs six events (got %)', v_events;
  end if;

  -- Changing to the current status fails and logs nothing.
  begin
    perform public.change_equipment_unit_status(
      v_unit_id, 'available', null,
      '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
    );
    raise exception 'changing to the current status must fail';
  exception
    when raise_exception then
      if sqlerrm = 'changing to the current status must fail' then
        raise;
      end if;
      if sqlerrm <> 'Status is unchanged.' then
        raise exception 'unexpected message for unchanged status: %', sqlerrm;
      end if;
  end;

  if (select count(*) from public.equipment_unit_events where unit_id = v_unit_id) <> v_events then
    raise exception 'a rejected status change must not log an event';
  end if;

  -- Invalid statuses, oversized notes, and unknown units are rejected.
  begin
    perform public.change_equipment_unit_status(
      v_unit_id, 'lost', null,
      '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
    );
    raise exception 'an unknown status must fail';
  exception
    when raise_exception then
      if sqlerrm = 'an unknown status must fail' then
        raise;
      end if;
      if sqlerrm <> 'Invalid unit status.' then
        raise exception 'unexpected message for invalid status: %', sqlerrm;
      end if;
  end;

  begin
    perform public.change_equipment_unit_status(
      v_unit_id, 'maintenance', repeat('x', 501),
      '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
    );
    raise exception 'a note over 500 characters must fail';
  exception
    when raise_exception then
      if sqlerrm = 'a note over 500 characters must fail' then
        raise;
      end if;
      if sqlerrm <> 'Note must be 500 characters or fewer.' then
        raise exception 'unexpected message for oversized note: %', sqlerrm;
      end if;
  end;

  begin
    perform public.change_equipment_unit_status(
      '0e000000-0000-4000-8000-000000000099', 'maintenance', null,
      '0a000000-0000-4000-8000-000000000001', 'Unit Admin'
    );
    raise exception 'an unknown unit must fail';
  exception
    when raise_exception then
      if sqlerrm = 'an unknown unit must fail' then
        raise;
      end if;
      if sqlerrm <> 'Unit not found.' then
        raise exception 'unexpected message for unknown unit: %', sqlerrm;
      end if;
  end;
end $$;

-- update_equipment_unit_serial trims and corrects a serial without logging a
-- lifecycle event; duplicate, blank, oversized, and unknown-unit requests fail.
do $$
declare
  v_unit_id uuid;
  v jsonb;
  v_events bigint;
begin
  select id into v_unit_id
    from public.equipment_units
   where serial_number = 'SN-200';

  v := public.update_equipment_unit_serial(v_unit_id, '  SN-201  ');
  if v->>'serial_number' is distinct from 'SN-201' then
    raise exception 'update_equipment_unit_serial trims the serial (got %)', v->>'serial_number';
  end if;
  if v->>'status' is distinct from 'available' then
    raise exception 'a serial correction keeps the status (got %)', v->>'status';
  end if;

  select count(*) into v_events
    from public.equipment_unit_events e
    join public.equipment_units u on u.id = e.unit_id
   where u.equipment_id in (
     '0e000000-0000-4000-8000-000000000001',
     '0e000000-0000-4000-8000-000000000002'
   );
  if v_events <> 8 then
    raise exception 'registration and status changes log eight events (got %)', v_events;
  end if;

  begin
    perform public.update_equipment_unit_serial(v_unit_id, 'SN-300');
    raise exception 'a duplicate serial correction must fail';
  exception
    when unique_violation then null;
  end;

  begin
    perform public.update_equipment_unit_serial(v_unit_id, '   ');
    raise exception 'a blank serial correction must fail';
  exception
    when raise_exception then
      if sqlerrm = 'a blank serial correction must fail' then
        raise;
      end if;
      if sqlerrm <> 'Serial number is required.' then
        raise exception 'unexpected message for blank correction: %', sqlerrm;
      end if;
  end;

  begin
    perform public.update_equipment_unit_serial(v_unit_id, repeat('S', 101));
    raise exception 'an oversized serial correction must fail';
  exception
    when raise_exception then
      if sqlerrm = 'an oversized serial correction must fail' then
        raise;
      end if;
      if sqlerrm <> 'Serial number must be 100 characters or fewer.' then
        raise exception 'unexpected message for oversized correction: %', sqlerrm;
      end if;
  end;

  begin
    perform public.update_equipment_unit_serial(
      '0e000000-0000-4000-8000-000000000099', 'SN-999'
    );
    raise exception 'an unknown unit serial correction must fail';
  exception
    when raise_exception then
      if sqlerrm = 'an unknown unit serial correction must fail' then
        raise;
      end if;
      if sqlerrm <> 'Unit not found.' then
        raise exception 'unexpected message for unknown correction: %', sqlerrm;
      end if;
  end;

  -- Editing a non-status column directly must not write a lifecycle event.
  update public.equipment_units
     set serial_number = 'SN-202'
   where id = v_unit_id;

  select count(*) into v_events
    from public.equipment_unit_events e
    join public.equipment_units u on u.id = e.unit_id
   where u.equipment_id in (
     '0e000000-0000-4000-8000-000000000001',
     '0e000000-0000-4000-8000-000000000002'
   );
  if v_events <> 8 then
    raise exception 'a non-status update must not log an event (got %)', v_events;
  end if;
end $$;

-- RLS and grants (authenticated clients) -------------------------------------

-- Capture totals (including any pre-existing data) so the admin read checks
-- hold on a populated database as well as a fresh one.
reset role;

select set_config(
  'test.expected_units',
  (select count(*)::text from public.equipment_units),
  true
);
select set_config(
  'test.expected_events',
  (select count(*)::text from public.equipment_unit_events),
  true
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"0a000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

-- A customer cannot read units or events.
do $$
declare
  v_units bigint;
  v_events bigint;
begin
  select count(*) into v_units from public.equipment_units;
  if v_units <> 0 then
    raise exception 'a customer cannot read equipment units (got % rows)', v_units;
  end if;

  select count(*) into v_events from public.equipment_unit_events;
  if v_events <> 0 then
    raise exception 'a customer cannot read unit lifecycle events (got % rows)', v_events;
  end if;
end $$;

-- A customer cannot call the write RPCs.
do $$
begin
  begin
    perform public.register_equipment_unit(
      '0e000000-0000-4000-8000-000000000001', 'SN-900', null, 'Sneaky'
    );
    raise exception 'a customer cannot call register_equipment_unit';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.update_equipment_unit_serial(
      '00000000-0000-0000-0000-000000000001', 'SN-900'
    );
    raise exception 'a customer cannot call update_equipment_unit_serial';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.change_equipment_unit_status(
      '00000000-0000-0000-0000-000000000001', 'retired', null, null, 'Sneaky'
    );
    raise exception 'a customer cannot call change_equipment_unit_status';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- A customer cannot write units directly.
do $$
begin
  begin
    insert into public.equipment_units (equipment_id, serial_number)
    values ('0e000000-0000-4000-8000-000000000001', 'SN-901');
    raise exception 'a customer cannot insert equipment units';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- Admins can read every unit and event, but still cannot write directly.
select set_config(
  'request.jwt.claims',
  '{"sub":"0a000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}',
  true
);

do $$
declare
  v_units bigint;
  v_events bigint;
begin
  select count(*) into v_units from public.equipment_units;
  if v_units <> current_setting('test.expected_units')::bigint then
    raise exception 'an admin reads every equipment unit (expected %, got %)',
      current_setting('test.expected_units'), v_units;
  end if;

  select count(*) into v_events from public.equipment_unit_events;
  if v_events <> current_setting('test.expected_events')::bigint then
    raise exception 'an admin reads every lifecycle event (expected %, got %)',
      current_setting('test.expected_events'), v_events;
  end if;
end $$;

do $$
begin
  begin
    insert into public.equipment_units (equipment_id, serial_number)
    values ('0e000000-0000-4000-8000-000000000001', 'SN-902');
    raise exception 'an admin cannot insert equipment units directly';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update public.equipment_units
       set serial_number = 'SN-903'
     where id = (select id from public.equipment_units limit 1);
    raise exception 'an admin cannot update equipment units directly';
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.equipment_unit_events (unit_id, to_status, actor_name)
    values (
      (select id from public.equipment_units limit 1),
      'available',
      'Sneaky'
    );
    raise exception 'an admin cannot insert unit events directly';
  exception
    when insufficient_privilege then null;
  end;
end $$;
