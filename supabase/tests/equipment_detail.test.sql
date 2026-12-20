-- Equipment detail fields (brand, specifications) and the customer-safe
-- aggregate unit count RPC.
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
    '0b000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'detail-admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"admin"}', '{"full_name":"Detail Admin"}'
  ),
  (
    '0b000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'detail-customer@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Detail Customer"}'
  );

insert into public.equipment_categories (id, name)
values ('0d000000-0000-4000-8000-000000000001', 'Tripods');

insert into public.equipment (
  id, category_id, name, description, brand, specifications,
  price_per_day, deprecated_value, stock
)
values (
  '0f000000-0000-4000-8000-000000000001',
  '0d000000-0000-4000-8000-000000000001',
  'Benro Tripod',
  'Benro Tripod available for camera support.',
  'Benro',
  '[{"label":"Weight","value":"1.6 kg"},{"label":"Material","value":"Aluminum"}]'::jsonb,
  500, 8000, 0
);

-- Functional behaviour (service role, the only role allowed to write) --------

set local role service_role;

do $$
declare
  v_counts jsonb;
  v_brand text;
  v_specs jsonb;
begin
  -- The new columns exist and persist what was written.
  select brand, specifications into v_brand, v_specs
    from public.equipment
   where id = '0f000000-0000-4000-8000-000000000001';

  if v_brand is distinct from 'Benro' then
    raise exception 'brand must persist (got %)', v_brand;
  end if;

  if v_specs is distinct from
    '[{"label":"Weight","value":"1.6 kg"},{"label":"Material","value":"Aluminum"}]'::jsonb
  then
    raise exception 'specifications must persist as a jsonb array (got %)', v_specs;
  end if;

  -- Register 3 available units and 1 damaged unit.
  insert into public.equipment_units (equipment_id, serial_number, status)
  values
    ('0f000000-0000-4000-8000-000000000001', 'TRIPOD-1', 'available'),
    ('0f000000-0000-4000-8000-000000000001', 'TRIPOD-2', 'available'),
    ('0f000000-0000-4000-8000-000000000001', 'TRIPOD-3', 'available'),
    ('0f000000-0000-4000-8000-000000000001', 'TRIPOD-4', 'damaged');

  v_counts := public.equipment_unit_counts('0f000000-0000-4000-8000-000000000001');

  if (v_counts->>'available')::integer <> 3 then
    raise exception 'unit counts report 3 available (got %)', v_counts->>'available';
  end if;
  if (v_counts->>'total')::integer <> 4 then
    raise exception 'unit counts report 4 total (got %)', v_counts->>'total';
  end if;
end $$;

-- Constraints ----------------------------------------------------------------

do $$
begin
  begin
    update public.equipment
       set brand = repeat('B', 101)
     where id = '0f000000-0000-4000-8000-000000000001';
    raise exception 'a brand over 100 characters must fail';
  exception
    when check_violation then null;
  end;

  begin
    update public.equipment
       set specifications = '{"label":"Weight"}'::jsonb
     where id = '0f000000-0000-4000-8000-000000000001';
    raise exception 'specifications that are not an array must fail';
  exception
    when check_violation then null;
  end;
end $$;

-- Grants + RLS (authenticated customer and anon) -----------------------------

reset role;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"0b000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_brand text;
  v_counts jsonb;
  v_units bigint;
begin
  -- Customer can read the detail fields of a non-archived equipment record.
  select brand into v_brand
    from public.equipment
   where id = '0f000000-0000-4000-8000-000000000001';
  if v_brand is distinct from 'Benro' then
    raise exception 'a customer can read equipment brand (got %)', v_brand;
  end if;

  -- Customer gets counts through the RPC without reading unit rows.
  v_counts := public.equipment_unit_counts('0f000000-0000-4000-8000-000000000001');
  if (v_counts->>'available')::integer <> 3
     or (v_counts->>'total')::integer <> 4 then
    raise exception 'a customer gets aggregate unit counts (got %)', v_counts;
  end if;

  select count(*) into v_units from public.equipment_units;
  if v_units <> 0 then
    raise exception 'a customer still cannot read equipment units (got % rows)', v_units;
  end if;
end $$;

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform public.equipment_unit_counts('0f000000-0000-4000-8000-000000000001');
    raise exception 'anon cannot call equipment_unit_counts';
  exception
    when insufficient_privilege then null;
  end;
end $$;
