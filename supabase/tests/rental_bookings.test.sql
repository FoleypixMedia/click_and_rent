-- Rental bookings: reference generation, constraints, immutable snapshots,
-- cascade behavior, and row-level security.
--
-- Runs with `npm run test:db`; the runner wraps this file in a transaction and
-- rolls it back. Each check raises with a readable message so a failure points
-- at the rule that broke.

-- Fixtures -------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values
  (
    '2b000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rental-a@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Rental Customer A"}'
  ),
  (
    '2b000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rental-b@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Rental Customer B"}'
  ),
  (
    '2b000000-0000-4000-8000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rental-admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"admin"}', '{"full_name":"Rental Admin"}'
  ),
  (
    '2b000000-0000-4000-8000-000000000004',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rental-cascade@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Rental Cascade Customer"}'
  );

insert into public.equipment_categories (id, name)
values ('2d000000-0000-4000-8000-000000000001', 'Rental Test Gear');

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock
)
values
  (
    '2e000000-0000-4000-8000-000000000001',
    '2d000000-0000-4000-8000-000000000001',
    'Rental Test Camera', 2500, 120000, 0
  ),
  (
    '2e000000-0000-4000-8000-000000000002',
    '2d000000-0000-4000-8000-000000000001',
    'Cascade Test Light', 500, 12000, 0
  );

set local role service_role;

-- Customer A: one fully specified booking and one default-reference booking.
insert into public.rentals (
  id, reference, customer_id, status, payment_status
)
values (
  '2c000000-0000-4000-8000-000000000001',
  'CR-AAAA-0001',
  '2b000000-0000-4000-8000-000000000001',
  'confirmed',
  'paid'
);

insert into public.rental_items (
  id, rental_id, equipment_id, equipment_name, price_per_day,
  quantity, start_date, end_date
)
values (
  '2f000000-0000-4000-8000-000000000001',
  '2c000000-0000-4000-8000-000000000001',
  '2e000000-0000-4000-8000-000000000001',
  'Rental Test Camera', 2500, 2, '2030-01-10', '2030-01-12'
);

insert into public.rentals (
  id, customer_id, status, payment_status
)
values (
  '2c000000-0000-4000-8000-000000000002',
  '2b000000-0000-4000-8000-000000000002',
  'cancelled',
  'unpaid'
);

insert into public.rental_items (
  id, rental_id, equipment_id, equipment_name, price_per_day,
  quantity, start_date, end_date
)
values (
  '2f000000-0000-4000-8000-000000000002',
  '2c000000-0000-4000-8000-000000000002',
  '2e000000-0000-4000-8000-000000000001',
  'Rental Test Camera', 2500, 1, '2029-12-01', '2029-12-02'
);

insert into public.rentals (
  id, customer_id, status, payment_status, hold_expires_at
)
values (
  '2c000000-0000-4000-8000-000000000003',
  '2b000000-0000-4000-8000-000000000001',
  'pending',
  'unpaid',
  now() + interval '24 hours'
);

insert into public.rental_items (
  id, rental_id, equipment_id, equipment_name, price_per_day,
  quantity, start_date, end_date
)
values (
  '2f000000-0000-4000-8000-000000000003',
  '2c000000-0000-4000-8000-000000000003',
  '2e000000-0000-4000-8000-000000000002',
  'Cascade Test Light', 500, 1, '2030-02-01', '2030-02-01'
);

-- A booking for the account-deletion cascade check.
insert into public.rentals (
  id, reference, customer_id, status, payment_status
)
values (
  '2c000000-0000-4000-8000-000000000004',
  'CR-CCCC-0004',
  '2b000000-0000-4000-8000-000000000004',
  'confirmed',
  'paid'
);

insert into public.rental_items (
  id, rental_id, equipment_id, equipment_name, price_per_day,
  quantity, start_date, end_date
)
values (
  '2f000000-0000-4000-8000-000000000004',
  '2c000000-0000-4000-8000-000000000004',
  '2e000000-0000-4000-8000-000000000001',
  'Rental Test Camera', 2500, 1, '2030-03-01', '2030-03-01'
);

-- Defaults and generated references ------------------------------------------

do $$
declare
  v_reference text;
  v_status text;
  v_payment text;
  v_other_reference text;
begin
  select reference, status, payment_status
    into v_reference, v_status, v_payment
    from public.rentals
   where id = '2c000000-0000-4000-8000-000000000002';

  if v_reference !~ '^CR-[A-Z0-9]{4}-[A-Z0-9]{4}$' then
    raise exception 'a generated reference must match CR-XXXX-XXXX (got %)', v_reference;
  end if;
  if v_status <> 'cancelled' or v_payment <> 'unpaid' then
    raise exception 'explicit status/payment values must be stored (got % / %)',
      v_status, v_payment;
  end if;

  select reference into v_other_reference
    from public.rentals
   where id = '2c000000-0000-4000-8000-000000000003';
  if v_other_reference !~ '^CR-[A-Z0-9]{4}-[A-Z0-9]{4}$' then
    raise exception 'a second generated reference must match the format (got %)',
      v_other_reference;
  end if;
  if v_other_reference = v_reference then
    raise exception 'two generated references must differ (both were %)', v_reference;
  end if;

  -- Explicitly omitted status/payment default to pending/unpaid; a pending
  -- booking still needs its hold deadline.
  begin
    insert into public.rentals (id, customer_id)
    values (
      '2c000000-0000-4000-8000-000000000099',
      '2b000000-0000-4000-8000-000000000001'
    );
    raise exception 'a pending booking without a hold expiry must fail';
  exception
    when check_violation then null;
  end;

  insert into public.rentals (id, customer_id, hold_expires_at)
  values (
    '2c000000-0000-4000-8000-000000000099',
    '2b000000-0000-4000-8000-000000000001',
    now() + interval '24 hours'
  );

  select reference, status, payment_status
    into v_reference, v_status, v_payment
    from public.rentals
   where id = '2c000000-0000-4000-8000-000000000099';

  if v_status <> 'pending' or v_payment <> 'unpaid' then
    raise exception 'new bookings must default to pending/unpaid (got % / %)',
      v_status, v_payment;
  end if;

  delete from public.rentals
   where id = '2c000000-0000-4000-8000-000000000099';
end $$;

-- Value constraints ----------------------------------------------------------

do $$
begin
  begin
    insert into public.rentals (customer_id, status)
    values ('2b000000-0000-4000-8000-000000000001', 'held');
    raise exception 'an invalid booking status must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.rentals (customer_id, payment_status)
    values ('2b000000-0000-4000-8000-000000000001', 'overdue');
    raise exception 'an invalid payment status must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.rentals (customer_id, reference)
    values ('2b000000-0000-4000-8000-000000000001', 'cr-ab12-cd34');
    raise exception 'a malformed reference must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.rentals (customer_id, reference, status)
    values ('2b000000-0000-4000-8000-000000000001', 'CR-AAAA-0001', 'confirmed');
    raise exception 'a duplicate reference must fail';
  exception
    when unique_violation then null;
  end;

  begin
    insert into public.rental_items (
      rental_id, equipment_name, price_per_day, quantity, start_date, end_date
    )
    values (
      '2c000000-0000-4000-8000-000000000001', '   ', 100, 1,
      '2030-01-10', '2030-01-11'
    );
    raise exception 'a blank equipment name must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.rental_items (
      rental_id, equipment_name, price_per_day, quantity, start_date, end_date
    )
    values (
      '2c000000-0000-4000-8000-000000000001', 'Light', -1, 1,
      '2030-01-10', '2030-01-11'
    );
    raise exception 'a negative price must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.rental_items (
      rental_id, equipment_name, price_per_day, quantity, start_date, end_date
    )
    values (
      '2c000000-0000-4000-8000-000000000001', 'Light', 100, 0,
      '2030-01-10', '2030-01-11'
    );
    raise exception 'a zero quantity must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.rental_items (
      rental_id, equipment_name, price_per_day, quantity, start_date, end_date
    )
    values (
      '2c000000-0000-4000-8000-000000000001', 'Light', 100, 100,
      '2030-01-10', '2030-01-11'
    );
    raise exception 'a quantity above 99 must fail';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.rental_items (
      rental_id, equipment_name, price_per_day, quantity, start_date, end_date
    )
    values (
      '2c000000-0000-4000-8000-000000000001', 'Light', 100, 1,
      '2030-01-12', '2030-01-11'
    );
    raise exception 'an end date before start must fail';
  exception
    when check_violation then null;
  end;
end $$;

-- Immutability and allowed status updates ------------------------------------

do $$
declare
  v_status text;
  v_payment text;
begin
  begin
    update public.rentals
       set reference = 'CR-ZZZZ-9999'
     where id = '2c000000-0000-4000-8000-000000000001';
    raise exception 'changing a reference must fail';
  exception
    when raise_exception then
      if sqlerrm = 'changing a reference must fail' then raise; end if;
      if sqlerrm <> 'Booking reference cannot be changed.' then
        raise exception 'unexpected error changing reference: %', sqlerrm;
      end if;
  end;

  begin
    update public.rentals
       set customer_id = '2b000000-0000-4000-8000-000000000002'
     where id = '2c000000-0000-4000-8000-000000000001';
    raise exception 'changing ownership must fail';
  exception
    when raise_exception then
      if sqlerrm = 'changing ownership must fail' then raise; end if;
      if sqlerrm <> 'Booking owner cannot be changed.' then
        raise exception 'unexpected error changing owner: %', sqlerrm;
      end if;
  end;

  begin
    update public.rental_items
       set price_per_day = 1
     where id = '2f000000-0000-4000-8000-000000000001';
    raise exception 'editing a rental item snapshot must fail';
  exception
    when raise_exception then
      if sqlerrm = 'editing a rental item snapshot must fail' then raise; end if;
      if sqlerrm <> 'Rental items are immutable snapshots.' then
        raise exception 'unexpected error editing item: %', sqlerrm;
      end if;
  end;

  update public.rentals
     set status = 'ongoing',
         payment_status = 'pending'
   where id = '2c000000-0000-4000-8000-000000000001';

  select status, payment_status
    into v_status, v_payment
    from public.rentals
   where id = '2c000000-0000-4000-8000-000000000001';

  if v_status <> 'ongoing' or v_payment <> 'pending' then
    raise exception 'status and payment status must stay editable (got % / %)',
      v_status, v_payment;
  end if;

  update public.rentals
     set payment_status = 'paid'
   where id = '2c000000-0000-4000-8000-000000000001';

  begin
    update public.rentals
       set status = 'confirmed'
     where id = '2c000000-0000-4000-8000-000000000001';
    raise exception 'an invalid status transition must fail';
  exception
    when raise_exception then
      if sqlerrm = 'an invalid status transition must fail' then raise; end if;
      if sqlerrm <> 'Invalid booking status transition: ongoing to confirmed.' then
        raise exception 'unexpected error for invalid transition: %', sqlerrm;
      end if;
  end;
end $$;

-- Equipment hard delete keeps the snapshot with a null link ------------------

do $$
declare
  v_equipment_id uuid;
  v_equipment_name text;
begin
  delete from public.equipment
   where id = '2e000000-0000-4000-8000-000000000002';

  select equipment_id, equipment_name
    into v_equipment_id, v_equipment_name
    from public.rental_items
   where id = '2f000000-0000-4000-8000-000000000003';

  if v_equipment_id is not null then
    raise exception 'deleting equipment must clear rental_items.equipment_id (got %)',
      v_equipment_id;
  end if;
  if v_equipment_name is distinct from 'Cascade Test Light' then
    raise exception 'deleting equipment must keep the name snapshot (got %)',
      v_equipment_name;
  end if;
end $$;

-- Deleting the auth user cascades the profile, bookings, and items -----------

reset role;

do $$
declare
  v_rentals bigint;
  v_items bigint;
begin
  delete from auth.users
   where id = '2b000000-0000-4000-8000-000000000004';

  select count(*) into v_rentals
    from public.rentals
   where id = '2c000000-0000-4000-8000-000000000004';
  if v_rentals <> 0 then
    raise exception 'deleting an account must remove its bookings (got % rows)', v_rentals;
  end if;

  select count(*) into v_items
    from public.rental_items
   where id = '2f000000-0000-4000-8000-000000000004';
  if v_items <> 0 then
    raise exception 'deleting an account must remove its rental items (got % rows)', v_items;
  end if;
end $$;

-- Row Level Security: customer A sees only their own bookings and items ------

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"2b000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_rentals bigint;
  v_items bigint;
begin
  select count(*) into v_rentals from public.rentals;
  if v_rentals <> 2 then
    raise exception 'customer A sees exactly their 2 bookings (got %)', v_rentals;
  end if;

  select count(*) into v_items from public.rental_items;
  if v_items <> 2 then
    raise exception 'customer A sees exactly their 2 rental items (got %)', v_items;
  end if;

  select count(*) into v_rentals
    from public.rentals
   where id = '2c000000-0000-4000-8000-000000000002';
  if v_rentals <> 0 then
    raise exception 'customer A must not see customer B booking';
  end if;

  select count(*) into v_items
    from public.rental_items
   where rental_id = '2c000000-0000-4000-8000-000000000002';
  if v_items <> 0 then
    raise exception 'customer A must not see another customer''s rental item';
  end if;

  begin
    insert into public.rentals (customer_id, hold_expires_at)
    values (
      '2b000000-0000-4000-8000-000000000001',
      now() + interval '24 hours'
    );
    raise exception 'a customer must not insert bookings';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update public.rentals
       set status = 'completed'
     where id = '2c000000-0000-4000-8000-000000000001';
    raise exception 'a customer must not update bookings';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.rental_items
     where id = '2f000000-0000-4000-8000-000000000001';
    raise exception 'a customer must not delete rental items';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.generate_rental_reference();
    raise exception 'a customer must not call the reference generator';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- RLS: admins read every booking and item, still read-only ------------------

select set_config(
  'request.jwt.claims',
  '{"sub":"2b000000-0000-4000-8000-000000000003","role":"authenticated","app_metadata":{"role":"admin"}}',
  true
);

do $$
declare
  v_rentals bigint;
  v_items bigint;
begin
  select count(*) into v_rentals from public.rentals;
  if v_rentals <> 3 then
    raise exception 'an admin sees every remaining booking (got %)', v_rentals;
  end if;

  select count(*) into v_items from public.rental_items;
  if v_items <> 3 then
    raise exception 'an admin sees every remaining rental item (got %)', v_items;
  end if;

  begin
    update public.rentals
       set status = 'cancelled'
     where id = '2c000000-0000-4000-8000-000000000001';
    raise exception 'an admin must not write bookings through the API';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- RLS: anonymous visitors have no access -------------------------------------

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform count(*) from public.rentals;
    raise exception 'anonymous visitors must not read bookings';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.rental_items;
    raise exception 'anonymous visitors must not read rental items';
  exception
    when insufficient_privilege then null;
  end;
end $$;
