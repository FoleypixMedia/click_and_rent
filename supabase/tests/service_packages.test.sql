-- Media service packages: constraints, atomic create/update RPCs, activation
-- rules, archived-equipment rejection, RLS, and grants (Scrum 33).
--
-- Runs with `npm run test:db`, which wraps this file in a transaction and rolls
-- it back. Each check raises with a readable message so a failure points at
-- the rule that broke.

-- Fixtures -------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values
  (
    '5a000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'package-admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"admin"}', '{"full_name":"Package Admin"}'
  ),
  (
    '5a000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'package-customer@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Package Customer"}'
  );

insert into public.equipment_categories (id, name)
values ('5c000000-0000-4000-8000-000000000001', 'Package Gear');

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock, archived
)
values
  (
    '5e000000-0000-4000-8000-000000000001',
    '5c000000-0000-4000-8000-000000000001',
    'Package Camera A', 2500, 120000, 2, false
  ),
  (
    '5e000000-0000-4000-8000-000000000002',
    '5c000000-0000-4000-8000-000000000001',
    'Package Light B', 500, 12000, 2, false
  ),
  (
    '5e000000-0000-4000-8000-000000000003',
    '5c000000-0000-4000-8000-000000000001',
    'Package Tripod C', 300, 6000, 1, false
  ),
  (
    '5e000000-0000-4000-8000-000000000004',
    '5c000000-0000-4000-8000-000000000001',
    'Archived Package Gear D', 1000, 10000, 1, true
  );

set local role service_role;

-- Table constraints, unique case-insensitive names, FKs, and cascade ----------

do $$
declare
  v_package_id uuid;
begin
  begin
    insert into public.service_packages (name, price)
    values ('   ', 100);
    raise exception 'a blank package name must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.service_packages (name, price)
    values (repeat('N', 101), 100);
    raise exception 'a package name over 100 characters must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.service_packages (name, price)
    values ('Negative Price Bundle', -1);
    raise exception 'a negative package price must fail';
  exception
    when check_violation then null;
  end;

  insert into public.service_packages (name, price, active)
  values ('Constraint Bundle', 100, false)
  returning id into v_package_id;

  begin
    insert into public.service_packages (name, price)
    values ('constraint bundle', 100);
    raise exception 'package names must be unique ignoring case';
  exception
    when unique_violation then null;
  end;

  begin
    insert into public.service_package_services (package_id, title, sort_order)
    values (v_package_id, '   ', 0);
    raise exception 'a blank service title must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.service_package_services (package_id, title, sort_order)
    values (v_package_id, repeat('S', 101), 0);
    raise exception 'a service title over 100 characters must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.service_package_services (package_id, title, description, sort_order)
    values (v_package_id, 'Valid Title', repeat('D', 501), 0);
    raise exception 'a service description over 500 characters must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.service_package_services (package_id, title, description, sort_order)
    values (v_package_id, 'Valid Title', '   ', 0);
    raise exception 'a blank service description must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.service_package_services (package_id, title, sort_order)
    values (v_package_id, 'Valid Title', -1);
    raise exception 'a negative service sort order must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.service_package_equipment (package_id, equipment_id, quantity, sort_order)
    values (v_package_id, '5e000000-0000-4000-8000-000000000001', 0, 0);
    raise exception 'zero equipment quantity must fail';
  exception
    when check_violation then null;
  end;

  insert into public.service_package_services (package_id, title, description, sort_order)
  values (v_package_id, 'Constraint Service', 'Description', 0);

  insert into public.service_package_equipment (package_id, equipment_id, quantity, sort_order)
  values (v_package_id, '5e000000-0000-4000-8000-000000000001', 1, 0);

  begin
    insert into public.service_package_equipment (package_id, equipment_id, quantity, sort_order)
    values (v_package_id, '5e000000-0000-4000-8000-000000000001', 2, 1);
    raise exception 'duplicate equipment in one package must fail';
  exception
    when unique_violation then null;
  end;

  begin
    delete from public.equipment
     where id = '5e000000-0000-4000-8000-000000000001';
    raise exception 'deleting referenced equipment must be restricted';
  exception
    when foreign_key_violation then null;
  end;

  delete from public.service_packages where id = v_package_id;

  if exists (
    select 1 from public.service_package_services where package_id = v_package_id
  ) or exists (
    select 1 from public.service_package_equipment where package_id = v_package_id
  ) then
    raise exception 'deleting a package must cascade to its child rows';
  end if;
end $$;

-- Create RPC: happy path, trimming, ordering, null descriptions, and price -----

do $$
declare
  v_pkg jsonb;
  v_id uuid;
  v_service public.service_package_services;
  v_equipment public.service_package_equipment;
begin
  v_pkg := public.create_service_package(
    '  Wedding Coverage  ',
    1500.5,
    true,
    jsonb_build_array(
      jsonb_build_object(
        'title', '  Photography coverage  ',
        'description', '  Six hours, two shooters  '
      ),
      jsonb_build_object('title', 'Highlight reel', 'description', '   ')
    ),
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000002',
        'quantity', 2
      ),
      jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001',
        'quantity', 1
      )
    )
  );
  v_id := (v_pkg->>'id')::uuid;
  perform set_config('test.package_a_id', v_id::text, true);

  if v_pkg->>'name' is distinct from 'Wedding Coverage' then
    raise exception 'create_service_package trims the package name (got %)',
      v_pkg->>'name';
  end if;
  if (v_pkg->>'price')::numeric <> 1500.50 then
    raise exception 'create_service_package stores the entered price (got %)',
      v_pkg->>'price';
  end if;
  if (v_pkg->>'active')::boolean is not true then
    raise exception 'create_service_package persists active state (got %)',
      v_pkg->>'active';
  end if;

  select * into v_service
    from public.service_package_services
   where package_id = v_id
     and sort_order = 0;
  if v_service.title <> 'Photography coverage'
     or v_service.description is distinct from 'Six hours, two shooters' then
    raise exception 'first service line is normalized and ordered (got %)', v_service;
  end if;

  select * into v_service
    from public.service_package_services
   where package_id = v_id
     and sort_order = 1;
  if v_service.title <> 'Highlight reel' or v_service.description is not null then
    raise exception 'blank service descriptions become null (got %)', v_service;
  end if;

  select * into v_equipment
    from public.service_package_equipment
   where package_id = v_id
     and sort_order = 0;
  if v_equipment.equipment_id <> '5e000000-0000-4000-8000-000000000002'
     or v_equipment.quantity <> 2 then
    raise exception 'first equipment requirement keeps input order (got %)', v_equipment;
  end if;

  select * into v_equipment
    from public.service_package_equipment
   where package_id = v_id
     and sort_order = 1;
  if v_equipment.equipment_id <> '5e000000-0000-4000-8000-000000000001'
     or v_equipment.quantity <> 1 then
    raise exception 'second equipment requirement keeps input order (got %)', v_equipment;
  end if;

  -- Zero price and inactive state are allowed.
  v_pkg := public.create_service_package(
    'Podcast Studio',
    0,
    false,
    jsonb_build_array(jsonb_build_object('title', 'Studio recording')),
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000002',
        'quantity', 1
      )
    )
  );
  perform set_config('test.package_b_id', (v_pkg->>'id')::text, true);
  if (v_pkg->>'price')::numeric <> 0 or (v_pkg->>'active')::boolean is not false then
    raise exception 'zero-price inactive package must be created as submitted (got %)', v_pkg;
  end if;

  -- Duplicate names are rejected case-insensitively after trimming.
  begin
    perform public.create_service_package(
      '  wedding COVERAGE  ',
      2000,
      true,
      jsonb_build_array(jsonb_build_object('title', 'Duplicate')),
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', '5e000000-0000-4000-8000-000000000001',
          'quantity', 1
        )
      )
    );
    raise exception 'duplicate package names must be rejected case-insensitively';
  exception
    when raise_exception then
      if sqlerrm = 'duplicate package names must be rejected case-insensitively' then
        raise;
      end if;
      if sqlerrm <> 'A service package with that name already exists.' then
        raise exception 'unexpected duplicate-name message: %', sqlerrm;
      end if;
  end;
end $$;

-- Create RPC validation rejects malformed fields and archived equipment --------

do $$
begin
  begin
    perform public.create_service_package(
      '   ', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'blank name must be rejected';
  exception when raise_exception then
    if sqlerrm = 'blank name must be rejected' then raise; end if;
    if sqlerrm <> 'Name is required.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      repeat('N', 101), 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'long name must be rejected';
  exception when raise_exception then
    if sqlerrm = 'long name must be rejected' then raise; end if;
    if sqlerrm <> 'Name must be 100 characters or fewer.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Bad Price Negative', -0.01, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'negative price must be rejected';
  exception when raise_exception then
    if sqlerrm = 'negative price must be rejected' then raise; end if;
    if sqlerrm <> 'Price must be 0 or greater.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Bad Price Decimals', 10.123, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'three-decimal price must be rejected';
  exception when raise_exception then
    if sqlerrm = 'three-decimal price must be rejected' then raise; end if;
    if sqlerrm <> 'Price must have at most 2 decimal places.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Bad Price Large', 10000000000, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'oversized price must be rejected';
  exception when raise_exception then
    if sqlerrm = 'oversized price must be rejected' then raise; end if;
    if sqlerrm <> 'Price is too large.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Bad Active', 100, null,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'null active state must be rejected';
  exception when raise_exception then
    if sqlerrm = 'null active state must be rejected' then raise; end if;
    if sqlerrm <> 'Active state is required.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'No Services', 100, true, '[]'::jsonb,
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'empty services must be rejected';
  exception when raise_exception then
    if sqlerrm = 'empty services must be rejected' then raise; end if;
    if sqlerrm <> 'Include at least one service.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Bad Services Shape', 100, true,
      jsonb_build_array(jsonb_build_object('title', '   ')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'blank service title must be rejected';
  exception when raise_exception then
    if sqlerrm = 'blank service title must be rejected' then raise; end if;
    if sqlerrm <> 'Service title is required.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Long Service Title', 100, true,
      jsonb_build_array(jsonb_build_object('title', repeat('S', 101))),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'long service title must be rejected';
  exception when raise_exception then
    if sqlerrm = 'long service title must be rejected' then raise; end if;
    if sqlerrm <> 'Service title must be 100 characters or fewer.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Long Service Description', 100, true,
      jsonb_build_array(jsonb_build_object(
        'title', 'Service', 'description', repeat('D', 501)
      )),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'long service description must be rejected';
  exception when raise_exception then
    if sqlerrm = 'long service description must be rejected' then raise; end if;
    if sqlerrm <> 'Service description must be 500 characters or fewer.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Bad Service Description Type', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service', 'description', 42)),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'non-string service description must be rejected';
  exception when raise_exception then
    if sqlerrm = 'non-string service description must be rejected' then raise; end if;
    if sqlerrm <> 'Service description must be 500 characters or fewer.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'No Equipment', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      '[]'::jsonb
    );
    raise exception 'empty equipment requirements must be rejected';
  exception when raise_exception then
    if sqlerrm = 'empty equipment requirements must be rejected' then raise; end if;
    if sqlerrm <> 'Include at least one equipment requirement.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Bad Equipment Id', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object('equipment_id', 'not-a-uuid', 'quantity', 1))
    );
    raise exception 'invalid equipment id must be rejected';
  exception when raise_exception then
    if sqlerrm = 'invalid equipment id must be rejected' then raise; end if;
    if sqlerrm <> 'Each equipment requirement needs a valid equipment id.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Zero Quantity', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 0
      ))
    );
    raise exception 'zero equipment quantity must be rejected by RPC';
  exception when raise_exception then
    if sqlerrm = 'zero equipment quantity must be rejected by RPC' then raise; end if;
    if sqlerrm <> 'Each equipment quantity must be a whole number of at least 1.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Fraction Quantity', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1.5
      ))
    );
    raise exception 'fractional equipment quantity must be rejected by RPC';
  exception when raise_exception then
    if sqlerrm = 'fractional equipment quantity must be rejected by RPC' then raise; end if;
    if sqlerrm <> 'Each equipment quantity must be a whole number of at least 1.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Duplicate Equipment', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
        ),
        jsonb_build_object(
          'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 2
        )
      )
    );
    raise exception 'duplicate equipment must be rejected by RPC';
  exception when raise_exception then
    if sqlerrm = 'duplicate equipment must be rejected by RPC' then raise; end if;
    if sqlerrm <> 'Each equipment model can appear only once in a service package.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Unknown Equipment', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000099', 'quantity', 1
      ))
    );
    raise exception 'unknown equipment must be rejected';
  exception when raise_exception then
    if sqlerrm = 'unknown equipment must be rejected' then raise; end if;
    if sqlerrm <> 'Equipment not found or archived.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  begin
    perform public.create_service_package(
      'Archived Equipment', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000004', 'quantity', 1
      ))
    );
    raise exception 'archived equipment must be rejected on create';
  exception when raise_exception then
    if sqlerrm = 'archived equipment must be rejected on create' then raise; end if;
    if sqlerrm <> 'Equipment not found or archived.' then raise exception 'unexpected message: %', sqlerrm; end if;
  end;

  if exists (
    select 1 from public.service_packages
     where name in (
       'Bad Price Negative', 'Bad Price Decimals', 'Bad Price Large',
       'Bad Active', 'No Services', 'Bad Services Shape',
       'Long Service Title', 'Long Service Description',
       'Bad Service Description Type', 'No Equipment', 'Bad Equipment Id',
       'Zero Quantity', 'Fraction Quantity', 'Duplicate Equipment',
       'Unknown Equipment', 'Archived Equipment'
     )
  ) then
    raise exception 'rejected create requests must not persist packages';
  end if;
end $$;

-- Update RPC replaces child rows atomically and validates duplicates/archived --

do $$
declare
  v_a constant uuid := current_setting('test.package_a_id')::uuid;
  v_b constant uuid := current_setting('test.package_b_id')::uuid;
  v_pkg jsonb;
  v_count bigint;
  v_service public.service_package_services;
  v_equipment public.service_package_equipment;
begin
  v_pkg := public.update_service_package(
    v_a,
    '  Wedding Coverage Plus  ',
    2499.99,
    true,
    jsonb_build_array(
      jsonb_build_object(
        'title', 'Full-day coverage',
        'description', 'Ten hours with second shooter'
      ),
      jsonb_build_object('title', 'Same-day edit')
    ),
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001',
        'quantity', 2
      ),
      jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000002',
        'quantity', 1
      )
    )
  );

  if v_pkg->>'name' is distinct from 'Wedding Coverage Plus'
     or (v_pkg->>'price')::numeric <> 2499.99 then
    raise exception 'update_service_package returns updated parent fields (got %)', v_pkg;
  end if;

  select count(*) into v_count
    from public.service_package_services
   where package_id = v_a;
  if v_count <> 2 then
    raise exception 'update replaces services with the submitted list (got %)', v_count;
  end if;

  select * into v_service
    from public.service_package_services
   where package_id = v_a and sort_order = 0;
  if v_service.title <> 'Full-day coverage'
     or v_service.description is distinct from 'Ten hours with second shooter' then
    raise exception 'updated service order and description are stored (got %)', v_service;
  end if;

  select * into v_service
    from public.service_package_services
   where package_id = v_a and sort_order = 1;
  if v_service.title <> 'Same-day edit' or v_service.description is not null then
    raise exception 'updated second service is stored in order (got %)', v_service;
  end if;

  select * into v_equipment
    from public.service_package_equipment
   where package_id = v_a and sort_order = 0;
  if v_equipment.equipment_id <> '5e000000-0000-4000-8000-000000000001'
     or v_equipment.quantity <> 2 then
    raise exception 'updated equipment order and quantity are stored (got %)', v_equipment;
  end if;

  -- An inactive package remains editable, and changing only its name's case is
  -- not a collision with itself.
  v_pkg := public.update_service_package(
    v_b,
    'podcast STUDIO',
    350.25,
    false,
    jsonb_build_array(jsonb_build_object('title', 'Podcast recording')),
    jsonb_build_array(jsonb_build_object(
      'equipment_id', '5e000000-0000-4000-8000-000000000002',
      'quantity', 1
    ))
  );
  if v_pkg->>'name' is distinct from 'podcast STUDIO'
     or (v_pkg->>'price')::numeric <> 350.25
     or (v_pkg->>'active')::boolean is not false then
    raise exception 'inactive package must stay editable (got %)', v_pkg;
  end if;

  -- Updating to another package's name is rejected regardless of case.
  begin
    perform public.update_service_package(
      v_b,
      ' wedding COVERAGE PLUS ',
      350.25,
      false,
      jsonb_build_array(jsonb_build_object('title', 'Podcast recording')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000002',
        'quantity', 1
      ))
    );
    raise exception 'renaming to an existing package name must fail';
  exception when raise_exception then
    if sqlerrm = 'renaming to an existing package name must fail' then raise; end if;
    if sqlerrm <> 'A service package with that name already exists.' then
      raise exception 'unexpected duplicate-name update message: %', sqlerrm;
    end if;
  end;

  if (select name from public.service_packages where id = v_b) <> 'podcast STUDIO' then
    raise exception 'failed rename must leave the package name unchanged';
  end if;

  -- Archived equipment is rejected on update, even when saving as inactive, and
  -- rolls back all parent/child changes atomically.
  begin
    perform public.update_service_package(
      v_b,
      'Podcast Studio Updated',
      999,
      false,
      jsonb_build_array(jsonb_build_object('title', 'Changed service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000004',
        'quantity', 1
      ))
    );
    raise exception 'archived equipment must be rejected on update';
  exception when raise_exception then
    if sqlerrm = 'archived equipment must be rejected on update' then raise; end if;
    if sqlerrm <> 'Equipment not found or archived.' then
      raise exception 'unexpected archived update message: %', sqlerrm;
    end if;
  end;

  if (select name from public.service_packages where id = v_b) <> 'podcast STUDIO'
     or (select price from public.service_packages where id = v_b) <> 350.25
     or (select count(*) from public.service_package_services where package_id = v_b) <> 1
     or not exists (
       select 1 from public.service_package_services
        where package_id = v_b and title = 'Podcast recording'
     )
     or not exists (
       select 1 from public.service_package_equipment
        where package_id = v_b
          and equipment_id = '5e000000-0000-4000-8000-000000000002'
          and quantity = 1
     ) then
    raise exception 'failed update must leave parent and child rows unchanged';
  end if;

  begin
    perform public.update_service_package(
      '5f000000-0000-4000-8000-000000000099',
      'Missing Package', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001',
        'quantity', 1
      ))
    );
    raise exception 'updating an unknown package must fail';
  exception when raise_exception then
    if sqlerrm = 'updating an unknown package must fail' then raise; end if;
    if sqlerrm <> 'Service package not found.' then
      raise exception 'unexpected unknown-package message: %', sqlerrm;
    end if;
  end;
end $$;

-- Activation rules and archived equipment -------------------------------------

do $$
declare
  v_c_id uuid;
  v_pkg jsonb;
begin
  v_pkg := public.create_service_package(
    'Tripod Add-on',
    800,
    true,
    jsonb_build_array(jsonb_build_object('title', 'Tripod setup')),
    jsonb_build_array(jsonb_build_object(
      'equipment_id', '5e000000-0000-4000-8000-000000000003',
      'quantity', 1
    ))
  );
  v_c_id := (v_pkg->>'id')::uuid;

  update public.equipment
     set archived = true
   where id = '5e000000-0000-4000-8000-000000000003';

  -- Deactivation stays allowed while a linked model is archived.
  v_pkg := public.set_service_package_active(v_c_id, false);
  if (v_pkg->>'active')::boolean is not false then
    raise exception 'deactivation must succeed even with archived equipment (got %)', v_pkg;
  end if;

  -- Reactivation is blocked until archived links are replaced or removed.
  begin
    perform public.set_service_package_active(v_c_id, true);
    raise exception 'activation with archived equipment must fail';
  exception when raise_exception then
    if sqlerrm = 'activation with archived equipment must fail' then raise; end if;
    if sqlerrm <> 'Included equipment is archived. Replace or remove it before activating this package.' then
      raise exception 'unexpected activation message: %', sqlerrm;
    end if;
  end;

  if (select active from public.service_packages where id = v_c_id) is not false then
    raise exception 'failed activation must leave the package inactive';
  end if;

  -- Replacing the archived link lets the package be saved and activated again.
  perform public.update_service_package(
    v_c_id,
    'Tripod Add-on',
    800,
    false,
    jsonb_build_array(jsonb_build_object('title', 'Tripod setup')),
    jsonb_build_array(jsonb_build_object(
      'equipment_id', '5e000000-0000-4000-8000-000000000001',
      'quantity', 1
    ))
  );
  v_pkg := public.set_service_package_active(v_c_id, true);
  if (v_pkg->>'active')::boolean is not true then
    raise exception 'activation after replacing archived equipment must succeed (got %)', v_pkg;
  end if;

  v_pkg := public.set_service_package_active(v_c_id, false);
  if (v_pkg->>'active')::boolean is not false then
    raise exception 'normal deactivation must succeed (got %)', v_pkg;
  end if;

  begin
    perform public.set_service_package_active(
      '5f000000-0000-4000-8000-000000000099', true
    );
    raise exception 'activating an unknown package must fail';
  exception when raise_exception then
    if sqlerrm = 'activating an unknown package must fail' then raise; end if;
    if sqlerrm <> 'Service package not found.' then
      raise exception 'unexpected unknown activation message: %', sqlerrm;
    end if;
  end;
end $$;

-- RLS and grants (authenticated clients and anonymous visitors) ---------------

reset role;

select set_config(
  'test.expected_packages',
  (select count(*)::text from public.service_packages),
  true
);
select set_config(
  'test.expected_package_services',
  (select count(*)::text from public.service_package_services),
  true
);
select set_config(
  'test.expected_package_equipment',
  (select count(*)::text from public.service_package_equipment),
  true
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"5a000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_active_id constant uuid := current_setting('test.package_a_id')::uuid;
  v_inactive_id constant uuid := current_setting('test.package_b_id')::uuid;
  v_count bigint;
begin
  if not exists (
    select 1 from public.service_packages where id = v_active_id and active
  ) then
    raise exception 'a customer reads active service packages';
  end if;

  if exists (
    select 1 from public.service_packages where id = v_inactive_id
  ) then
    raise exception 'a customer must not read inactive service packages';
  end if;

  select count(*) into v_count
    from public.service_package_services
   where package_id = v_active_id;
  if v_count <> 2 then
    raise exception 'a customer reads included services of active packages (got %)', v_count;
  end if;

  select count(*) into v_count
    from public.service_package_services
   where package_id = v_inactive_id;
  if v_count <> 0 then
    raise exception 'a customer must not read services of inactive packages (got %)', v_count;
  end if;

  select count(*) into v_count
    from public.service_package_equipment
   where package_id = v_active_id;
  if v_count <> 2 then
    raise exception 'a customer reads equipment requirements of active packages (got %)', v_count;
  end if;

  select count(*) into v_count
    from public.service_package_equipment
   where package_id = v_inactive_id;
  if v_count <> 0 then
    raise exception 'a customer must not read equipment requirements of inactive packages (got %)', v_count;
  end if;

  begin
    insert into public.service_packages (name, price)
    values ('Customer Insert', 100);
    raise exception 'a customer must not insert service packages';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.service_packages
       set price = 1
     where id = v_active_id;
    raise exception 'a customer must not update service packages';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.service_packages
     where id = v_active_id;
    raise exception 'a customer must not delete service packages';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.service_package_services
       set title = 'Hacked'
     where package_id = v_active_id;
    raise exception 'a customer must not update package services';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.service_package_equipment
     where package_id = v_active_id;
    raise exception 'a customer must not delete package equipment';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.create_service_package(
      'Customer RPC', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'a customer must not call create_service_package';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.update_service_package(
      v_active_id, 'Customer RPC', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'a customer must not call update_service_package';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.set_service_package_active(v_active_id, false);
    raise exception 'a customer must not call set_service_package_active';
  exception when insufficient_privilege then null;
  end;
end $$;

-- RLS: admins read every package and child row, still read-only for direct writes

select set_config(
  'request.jwt.claims',
  '{"sub":"5a000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}',
  true
);

do $$
declare
  v_packages bigint;
  v_services bigint;
  v_equipment bigint;
begin
  select count(*) into v_packages from public.service_packages;
  if v_packages <> current_setting('test.expected_packages')::bigint then
    raise exception 'an admin reads every service package (expected %, got %)',
      current_setting('test.expected_packages'), v_packages;
  end if;

  select count(*) into v_services from public.service_package_services;
  if v_services <> current_setting('test.expected_package_services')::bigint then
    raise exception 'an admin reads every package service (expected %, got %)',
      current_setting('test.expected_package_services'), v_services;
  end if;

  select count(*) into v_equipment from public.service_package_equipment;
  if v_equipment <> current_setting('test.expected_package_equipment')::bigint then
    raise exception 'an admin reads every package equipment requirement (expected %, got %)',
      current_setting('test.expected_package_equipment'), v_equipment;
  end if;

  begin
    insert into public.service_package_services (package_id, title, sort_order)
    values (current_setting('test.package_a_id')::uuid, 'Admin Direct', 99);
    raise exception 'an admin must not insert package services directly';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.service_packages
       set active = false
     where id = current_setting('test.package_a_id')::uuid;
    raise exception 'an admin must not update service packages directly';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.service_package_equipment
     where package_id = current_setting('test.package_a_id')::uuid;
    raise exception 'an admin must not delete package equipment directly';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.create_service_package(
      'Admin RPC', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'an admin must not call create_service_package through the API';
  exception when insufficient_privilege then null;
  end;
end $$;

-- RLS: anonymous visitors have no access --------------------------------------

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform count(*) from public.service_packages;
    raise exception 'anonymous visitors must not read service packages';
  exception when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.service_package_services;
    raise exception 'anonymous visitors must not read package services';
  exception when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.service_package_equipment;
    raise exception 'anonymous visitors must not read package equipment';
  exception when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.equipment;
    raise exception 'anonymous visitors must not read equipment directly';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.create_service_package(
      'Anon RPC', 100, true,
      jsonb_build_array(jsonb_build_object('title', 'Service')),
      jsonb_build_array(jsonb_build_object(
        'equipment_id', '5e000000-0000-4000-8000-000000000001', 'quantity', 1
      ))
    );
    raise exception 'anonymous visitors must not call create_service_package';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Public package read model RPCs (Scrum 34) ----------------------------------
--
-- Anonymous visitors and authenticated customers browse active packages
-- through the security-definer read functions while direct table access and
-- writes stay denied. Archived equipment stays visible with its archived flag.

reset role;
set local role service_role;

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock, archived
)
values (
  '5e000000-0000-4000-8000-000000000005',
  '5c000000-0000-4000-8000-000000000001',
  'Archived After Activation Gear', 1000, 10000, 1, false
);

do $$
declare
  v_pkg jsonb;
begin
  v_pkg := public.create_service_package(
    'Archive After Activation',
    900,
    true,
    jsonb_build_array(
      jsonb_build_object(
        'title', 'First included item',
        'description', 'Included before archive'
      ),
      jsonb_build_object('title', 'Second included item')
    ),
    jsonb_build_array(jsonb_build_object(
      'equipment_id', '5e000000-0000-4000-8000-000000000005',
      'quantity', 3
    ))
  );
  perform set_config('test.package_d_id', v_pkg->>'id', true);
end $$;

update public.equipment
   set archived = true
 where id = '5e000000-0000-4000-8000-000000000005';

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  v_list jsonb;
  v_package jsonb;
  v_detail jsonb;
  v_services jsonb;
  v_equipment jsonb;
  v_a_id constant uuid := current_setting('test.package_a_id')::uuid;
  v_b_id constant uuid := current_setting('test.package_b_id')::uuid;
  v_d_id constant uuid := current_setting('test.package_d_id')::uuid;
begin
  v_list := public.get_public_service_packages();
  if jsonb_typeof(v_list) is distinct from 'array' then
    raise exception 'public package list must be a JSON array (got %)', v_list;
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_list) p
     where p->>'id' = v_b_id::text
  ) then
    raise exception 'public package list must hide inactive packages';
  end if;

  select p into v_package
    from jsonb_array_elements(v_list) p
   where p->>'id' = v_a_id::text;
  if v_package is null then
    raise exception 'public package list must include active packages';
  end if;
  if v_package->>'name' <> 'Wedding Coverage Plus'
     or (v_package->>'price')::numeric <> 2499.99 then
    raise exception 'public package list returns header fields (got %)', v_package;
  end if;

  v_services := v_package->'services';
  if jsonb_array_length(v_services) <> 2 then
    raise exception 'public package list returns every included service (got %)', v_services;
  end if;
  if v_services->0->>'title' <> 'Full-day coverage'
     or v_services->0->>'description' is distinct from 'Ten hours with second shooter'
     or v_services->1->>'title' <> 'Same-day edit'
     or v_services->1->>'description' is not null then
    raise exception 'public included services keep order and descriptions (got %)', v_services;
  end if;

  v_equipment := v_package->'equipment';
  if jsonb_array_length(v_equipment) <> 2
     or v_equipment->0->>'equipment_id' <> '5e000000-0000-4000-8000-000000000001'
     or v_equipment->0->>'name' <> 'Package Camera A'
     or (v_equipment->0->>'quantity')::integer <> 2
     or (v_equipment->0->>'archived')::boolean is not false
     or v_equipment->1->>'name' <> 'Package Light B'
     or (v_equipment->1->>'quantity')::integer <> 1 then
    raise exception 'public equipment requirements keep order and names (got %)', v_equipment;
  end if;

  if (
    select array_agg(k order by k)
      from jsonb_object_keys(v_equipment->0) as k
  ) is distinct from array['archived', 'equipment_id', 'name', 'quantity'] then
    raise exception 'public equipment requirements expose only the customer projection (got %)', v_equipment->0;
  end if;

  v_detail := public.get_public_service_package(v_a_id);
  if v_detail is distinct from v_package then
    raise exception 'public package detail matches the list entry (got %)', v_detail;
  end if;

  if public.get_public_service_package(v_b_id) is not null then
    raise exception 'public package detail must hide inactive packages';
  end if;
  if public.get_public_service_package('5f000000-0000-4000-8000-000000000099') is not null then
    raise exception 'public package detail must return null for unknown packages';
  end if;
  if public.get_public_service_package(null) is not null then
    raise exception 'public package detail must return null for a null id';
  end if;

  -- An active package can still reference a model archived after activation.
  select p into v_package
    from jsonb_array_elements(v_list) p
   where p->>'id' = v_d_id::text;
  if v_package is null then
    raise exception 'active package with archived equipment stays in the public list';
  end if;
  v_equipment := v_package->'equipment';
  if jsonb_array_length(v_equipment) <> 1
     or v_equipment->0->>'name' <> 'Archived After Activation Gear'
     or (v_equipment->0->>'quantity')::integer <> 3
     or (v_equipment->0->>'archived')::boolean is not true then
    raise exception 'archived equipment stays visible with an archived flag (got %)', v_equipment;
  end if;

  if (
    select t.ord
      from jsonb_array_elements(v_list) with ordinality as t(p, ord)
     where t.p->>'name' = 'Archive After Activation'
  ) >= (
    select t.ord
      from jsonb_array_elements(v_list) with ordinality as t(p, ord)
     where t.p->>'name' = 'Wedding Coverage Plus'
  ) then
    raise exception 'public package list must be ordered by name A to Z';
  end if;
end $$;

-- Authenticated customers retain direct active-package reads and can use the
-- same public read RPCs.
reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"5a000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_a_id constant uuid := current_setting('test.package_a_id')::uuid;
  v_package jsonb;
begin
  select p into v_package
    from jsonb_array_elements(public.get_public_service_packages()) p
   where p->>'id' = v_a_id::text;
  if v_package is null or v_package->>'name' is distinct from 'Wedding Coverage Plus' then
    raise exception 'authenticated customers can use the public package read model';
  end if;
  if public.get_public_service_package(v_a_id) is null then
    raise exception 'authenticated customers can read public package details';
  end if;
end $$;
