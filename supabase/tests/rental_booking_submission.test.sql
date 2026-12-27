-- Rental booking submission, status transitions, lazy hold expiry, event log,
-- reservation sync, RLS, and grants (Scrum 31).
--
-- Runs under scripts/test-db.mjs in a rolled-back transaction.

-- Fixtures -------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data
)
values
  (
    '4b000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'submit-customer-a@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Submit Customer A"}'
  ),
  (
    '4b000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'submit-customer-b@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"customer"}', '{"full_name":"Submit Customer B"}'
  ),
  (
    '4b000000-0000-4000-8000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'submit-admin@test.local',
    crypt('password-123', gen_salt('bf')), now(),
    '{"role":"admin"}', '{"full_name":"Submit Admin"}'
  );

insert into public.equipment_categories (id, name)
values ('4c000000-0000-4000-8000-000000000001', 'Submission Gear');

insert into public.equipment (
  id, category_id, name, price_per_day, deprecated_value, stock
)
values
  (
    '4e000000-0000-4000-8000-000000000001',
    '4c000000-0000-4000-8000-000000000001',
    'Booking Test Camera', 2500, 120000, 0
  ),
  (
    '4e000000-0000-4000-8000-000000000002',
    '4c000000-0000-4000-8000-000000000001',
    'Booking Test Light', 500, 12000, 0
  ),
  (
    '4e000000-0000-4000-8000-000000000003',
    '4c000000-0000-4000-8000-000000000001',
    'Archived Booking Gear', 1000, 10000, 0
  );

set local role service_role;

insert into public.equipment_units (id, equipment_id, serial_number, status)
values
  ('4f000000-0000-4000-8000-000000000001', '4e000000-0000-4000-8000-000000000001', 'SUBMIT-CAM-1', 'available'),
  ('4f000000-0000-4000-8000-000000000002', '4e000000-0000-4000-8000-000000000001', 'SUBMIT-CAM-2', 'available'),
  ('4f000000-0000-4000-8000-000000000003', '4e000000-0000-4000-8000-000000000002', 'SUBMIT-LIGHT-1', 'available'),
  ('4f000000-0000-4000-8000-000000000004', '4e000000-0000-4000-8000-000000000003', 'SUBMIT-ARCHIVED-1', 'available');

update public.equipment
   set archived = true
 where id = '4e000000-0000-4000-8000-000000000003';

-- Submission, idempotency, snapshots, holds, and creation event ---------------

do $$
declare
  v_customer_a constant uuid := '4b000000-0000-4000-8000-000000000001';
  v_customer_b constant uuid := '4b000000-0000-4000-8000-000000000002';
  v_camera constant uuid := '4e000000-0000-4000-8000-000000000001';
  v_light constant uuid := '4e000000-0000-4000-8000-000000000002';
  v_key constant uuid := '4a000000-0000-4000-8000-000000000001';
  v_lines jsonb;
  v_result jsonb;
  v_retry jsonb;
  v_other jsonb;
  v_booking public.rentals;
  v_holds integer;
  v_items integer;
  v_events integer;
  v_event public.rental_status_events;
begin
  perform set_config(
    'request.jwt.claims',
    format('{"sub":"%s","role":"authenticated"}', v_customer_a),
    true
  );

  v_lines := jsonb_build_array(
    jsonb_build_object(
      'equipment_id', v_camera,
      'start_date', '2035-03-10',
      'end_date', '2035-03-11',
      'quantity', 1
    )
  );

  v_result := public.submit_rental_booking(v_lines, v_key);

  if v_result is null or jsonb_typeof(v_result) <> 'object' then
    raise exception 'submission must return a booking object (got %)', v_result;
  end if;
  if v_result ? 'submission_key' then
    raise exception 'submission result must not expose the idempotency key';
  end if;
  if v_result->>'reference' !~ '^CR-[A-Z0-9]{4}-[A-Z0-9]{4}$' then
    raise exception 'submission must assign a unique booking reference (got %)',
      v_result->>'reference';
  end if;
  if v_result->>'status' <> 'pending'
     or v_result->>'payment_status' <> 'unpaid'
     or v_result->>'customer_id' <> v_customer_a::text then
    raise exception 'new booking must be pending/unpaid and owned by the caller (got %)', v_result;
  end if;
  if (v_result->>'hold_expires_at')::timestamptz < now() + interval '23 hours'
     or (v_result->>'hold_expires_at')::timestamptz > now() + interval '25 hours' then
    raise exception 'new booking hold must expire about 24 hours out (got %)',
      v_result->>'hold_expires_at';
  end if;
  if jsonb_array_length(v_result->'rental_items') <> 1 then
    raise exception 'submission must snapshot one rental item per line (got %)', v_result;
  end if;
  if v_result->'rental_items'->0->>'equipment_name' <> 'Booking Test Camera'
     or (v_result->'rental_items'->0->>'price_per_day')::numeric <> 2500
     or (v_result->'rental_items'->0->>'quantity')::integer <> 1
     or v_result->'rental_items'->0->>'start_date' <> '2035-03-10'
     or v_result->'rental_items'->0->>'end_date' <> '2035-03-11' then
    raise exception 'rental item must snapshot database equipment data (got %)',
      v_result->'rental_items';
  end if;

  select * into v_booking
    from public.rentals
   where id = (v_result->>'id')::uuid;
  if v_booking.customer_id <> v_customer_a
     or v_booking.submission_key <> v_key
     or v_booking.hold_expires_at is null then
    raise exception 'booking row must persist owner, key, and hold deadline (got %)', v_booking;
  end if;

  select count(*) into v_holds
    from public.equipment_reservations
   where rental_id = v_booking.id;
  if v_holds <> 1 then
    raise exception 'submission must hold one physical unit per requested unit (got %)', v_holds;
  end if;
  if exists (
    select 1
      from public.equipment_reservations
     where rental_id = v_booking.id
       and (
         status <> 'held'
         or hold_expires_at is distinct from v_booking.hold_expires_at
         or reserved_from <> '2035-03-09 16:00+00'::timestamptz
         or reserved_to <> '2035-03-11 16:00+00'::timestamptz
       )
  ) then
    raise exception 'submission holds must use Manila inclusive-day windows and the 24h expiry';
  end if;

  select count(*) into v_items
    from public.rental_items
   where rental_id = v_booking.id;
  if v_items <> 1 then
    raise exception 'submission must persist one rental item (got %)', v_items;
  end if;

  select count(*) into v_events
    from public.rental_status_events
   where rental_id = v_booking.id;
  if v_events <> 1 then
    raise exception 'submission must log exactly one creation event (got %)', v_events;
  end if;
  select * into v_event
    from public.rental_status_events
   where rental_id = v_booking.id;
  if v_event.from_status is not null
     or v_event.to_status <> 'pending'
     or v_event.actor_id is distinct from v_customer_a
     or v_event.actor_role <> 'customer'
     or v_event.note is not null then
    raise exception 'creation event must record null -> pending by the customer (got %)', v_event;
  end if;

  -- Idempotent retries return the same booking and create nothing new.
  v_retry := public.submit_rental_booking(v_lines, v_key);
  if v_retry->>'id' <> v_result->>'id'
     or v_retry->>'reference' <> v_result->>'reference' then
    raise exception 'retrying the same key must return the existing booking (got %)', v_retry;
  end if;
  v_retry := public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light,
        'start_date', '2035-04-01',
        'end_date', '2035-04-02',
        'quantity', 1
      )
    ),
    v_key
  );
  if v_retry->>'id' <> v_result->>'id' then
    raise exception 'retry with a different payload must still return the existing booking';
  end if;

  if (select count(*) from public.rentals where customer_id = v_customer_a) <> 1
     or (select count(*) from public.rental_items where rental_id = v_booking.id) <> 1
     or (select count(*) from public.equipment_reservations where rental_id = v_booking.id) <> 1
     or (select count(*) from public.rental_status_events where rental_id = v_booking.id) <> 1 then
    raise exception 'idempotent retries must not create duplicate rows';
  end if;

  -- The idempotency key is scoped per customer: another customer can reuse it.
  perform set_config(
    'request.jwt.claims',
    format('{"sub":"%s","role":"authenticated"}', v_customer_b),
    true
  );
  v_other := public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light,
        'start_date', '2035-04-01',
        'end_date', '2035-04-02',
        'quantity', 1
      )
    ),
    v_key
  );
  if v_other->>'id' = v_result->>'id'
     or v_other->>'reference' = v_result->>'reference'
     or v_other->>'customer_id' <> v_customer_b::text then
    raise exception 'idempotency key must be unique per customer (got %)', v_other;
  end if;

  -- Snapshots use current database values and survive later equipment edits.
  perform set_config(
    'request.jwt.claims',
    format('{"sub":"%s","role":"authenticated"}', v_customer_a),
    true
  );
  update public.equipment
     set name = 'Renamed Booking Camera',
         price_per_day = 3100
   where id = v_camera;

  v_other := public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera,
        'start_date', '2035-03-10',
        'end_date', '2035-03-11',
        'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-000000000002'
  );
  if v_other->'rental_items'->0->>'equipment_name' <> 'Renamed Booking Camera'
     or (v_other->'rental_items'->0->>'price_per_day')::numeric <> 3100 then
    raise exception 'new submissions must snapshot current database name and price (got %)',
      v_other->'rental_items';
  end if;

  if exists (
    select 1
      from public.rental_items
     where rental_id = v_booking.id
       and (
         equipment_name <> 'Booking Test Camera'
         or price_per_day <> 2500
         or quantity <> 1
         or start_date <> '2035-03-10'::date
         or end_date <> '2035-03-11'::date
       )
  ) then
    raise exception 'existing booking snapshot must not change after equipment edits';
  end if;
end $$;

-- Submission validation and atomic rollback ----------------------------------

do $$
declare
  v_customer_a constant uuid := '4b000000-0000-4000-8000-000000000001';
  v_camera constant uuid := '4e000000-0000-4000-8000-000000000001';
  v_light constant uuid := '4e000000-0000-4000-8000-000000000002';
  v_archived constant uuid := '4e000000-0000-4000-8000-000000000003';
  v_customer_claims text := '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}';
  v_many jsonb;
  v_case record;
  v_actual text;
  v_failed boolean;
  v_key uuid;
  v_ok boolean;
begin
  perform set_config('request.jwt.claims', v_customer_claims, true);

  select jsonb_agg(
    jsonb_build_object(
      'equipment_id', v_camera,
      'start_date', '2035-06-01',
      'end_date', '2035-06-02',
      'quantity', 1
    )
  )
    into v_many
    from generate_series(1, 51);

  -- Auth requirement.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  begin
    perform public.submit_rental_booking(
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_camera, 'start_date', '2035-06-01',
          'end_date', '2035-06-02', 'quantity', 1
        )
      ),
      '4a000000-0000-4000-8000-000000000090'
    );
    raise exception 'unsigned submit must fail';
  exception
    when raise_exception then
      if sqlerrm = 'unsigned submit must fail' then raise; end if;
      if sqlerrm <> 'Sign in to submit a booking.' then
        raise exception 'unexpected error for unsigned submit: %', sqlerrm;
      end if;
  end;
  perform set_config('request.jwt.claims', v_customer_claims, true);

  for v_case in
    select * from (values
      (
        'missing key',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera, 'start_date', '2035-06-01',
            'end_date', '2035-06-02', 'quantity', 1
          )
        ),
        null::uuid,
        'Submission key is required.'
      ),
      (
        'non-array lines',
        '{}'::jsonb,
        '4a000000-0000-4000-8000-000000000091'::uuid,
        'Selection lines must be a JSON array.'
      ),
      (
        'empty lines',
        '[]'::jsonb,
        '4a000000-0000-4000-8000-000000000092'::uuid,
        'Selection must include between 1 and 50 lines.'
      ),
      (
        'too many lines',
        v_many,
        '4a000000-0000-4000-8000-000000000093'::uuid,
        'Selection must include between 1 and 50 lines.'
      ),
      (
        'non-object line',
        jsonb_build_array('camera'),
        '4a000000-0000-4000-8000-000000000094'::uuid,
        'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.'
      ),
      (
        'bad equipment id',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', 'not-a-uuid', 'start_date', '2035-06-01',
            'end_date', '2035-06-02', 'quantity', 1
          )
        ),
        '4a000000-0000-4000-8000-000000000095'::uuid,
        'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.'
      ),
      (
        'bad quantity',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera, 'start_date', '2035-06-01',
            'end_date', '2035-06-02', 'quantity', 0
          )
        ),
        '4a000000-0000-4000-8000-000000000096'::uuid,
        'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.'
      ),
      (
        'quantity above max',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera, 'start_date', '2035-06-01',
            'end_date', '2035-06-02', 'quantity', 100
          )
        ),
        '4a000000-0000-4000-8000-000000000097'::uuid,
        'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.'
      ),
      (
        'bad date format',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera, 'start_date', '06/01/2035',
            'end_date', '2035-06-02', 'quantity', 1
          )
        ),
        '4a000000-0000-4000-8000-000000000098'::uuid,
        'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.'
      ),
      (
        'invalid calendar date',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera, 'start_date', '2035-02-30',
            'end_date', '2035-03-02', 'quantity', 1
          )
        ),
        '4a000000-0000-4000-8000-000000000099'::uuid,
        'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.'
      ),
      (
        'end before start',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera, 'start_date', '2035-06-02',
            'end_date', '2035-06-01', 'quantity', 1
          )
        ),
        '4a000000-0000-4000-8000-00000000009a'::uuid,
        'Each line needs an equipment id, quantity between 1 and 99, and valid rental dates.'
      ),
      (
        'past dates',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_camera, 'start_date', '2000-01-01',
            'end_date', '2000-01-02', 'quantity', 1
          )
        ),
        '4a000000-0000-4000-8000-00000000009b'::uuid,
        'Rental dates cannot be in the past.'
      ),
      (
        'archived equipment',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', v_archived, 'start_date', '2035-06-01',
            'end_date', '2035-06-02', 'quantity', 1
          )
        ),
        '4a000000-0000-4000-8000-00000000009c'::uuid,
        'Equipment not found or archived.'
      ),
      (
        'unknown equipment',
        jsonb_build_array(
          jsonb_build_object(
            'equipment_id', '4e000000-0000-4000-8000-0000000000ff',
            'start_date', '2035-06-01', 'end_date', '2035-06-02', 'quantity', 1
          )
        ),
        '4a000000-0000-4000-8000-00000000009d'::uuid,
        'Equipment not found or archived.'
      )
    ) as cases(label, lines, key, expected)
  loop
    v_failed := false;
    v_actual := null;
    begin
      perform public.submit_rental_booking(v_case.lines, v_case.key);
    exception
      when others then
        v_failed := true;
        v_actual := sqlerrm;
    end;
    if not v_failed then
      raise exception 'expected "%" for % but submission succeeded',
        v_case.expected, v_case.label;
    end if;
    if v_actual <> v_case.expected then
      raise exception 'expected "%" for %, got "%"', v_case.expected, v_case.label, v_actual;
    end if;
  end loop;

  -- Over-demanding availability rolls back the booking, items, holds, events.
  v_key := '4a000000-0000-4000-8000-0000000000a1';
  v_failed := false;
  begin
    perform public.submit_rental_booking(
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_camera, 'start_date', '2035-07-01',
          'end_date', '2035-07-02', 'quantity', 1
        ),
        jsonb_build_object(
          'equipment_id', v_light, 'start_date', '2035-07-01',
          'end_date', '2035-07-02', 'quantity', 2
        )
      ),
      v_key
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed
     or v_actual <> 'One or more selected units are no longer available for those dates.' then
    raise exception 'over-demanded multi-line selection must fail with availability error (got %)',
      v_actual;
  end if;
  if exists (
    select 1 from public.rentals
     where customer_id = v_customer_a
       and submission_key = v_key
  ) or exists (
    select 1
      from public.rental_items i
      join public.rentals r on r.id = i.rental_id
     where r.submission_key = v_key
  ) or exists (
    select 1
      from public.equipment_reservations res
      join public.rentals r on r.id = res.rental_id
     where r.submission_key = v_key
  ) or exists (
    select 1
      from public.rental_status_events e
      join public.rentals r on r.id = e.rental_id
     where r.submission_key = v_key
  ) then
    raise exception 'failed submission must roll back every booking row';
  end if;

  -- Fill both camera units, then a competing submission for the same window
  -- fails atomically.
  perform public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera, 'start_date', '2035-08-01',
        'end_date', '2035-08-02', 'quantity', 2
      )
    ),
    '4a000000-0000-4000-8000-0000000000a2'
  );
  v_key := '4a000000-0000-4000-8000-0000000000a3';
  v_ok := false;
  begin
    perform public.submit_rental_booking(
      jsonb_build_array(
        jsonb_build_object(
          'equipment_id', v_camera, 'start_date', '2035-08-01',
          'end_date', '2035-08-02', 'quantity', 1
        )
      ),
      v_key
    );
  exception
    when others then
      v_ok := true;
      v_actual := sqlerrm;
  end;
  if not v_ok
     or v_actual <> 'One or more selected units are no longer available for those dates.' then
    raise exception 'competing submission must fail with availability error (got %)', v_actual;
  end if;
  if exists (
    select 1 from public.rentals
     where customer_id = v_customer_a
       and submission_key = v_key
  ) then
    raise exception 'competing submission must not leave a booking row';
  end if;
end $$;

-- Lazy expiry sweep and expired confirmation ---------------------------------

do $$
declare
  v_customer_a constant uuid := '4b000000-0000-4000-8000-000000000001';
  v_camera constant uuid := '4e000000-0000-4000-8000-000000000001';
  v_light constant uuid := '4e000000-0000-4000-8000-000000000002';
  v_key_a uuid := '4a000000-0000-4000-8000-0000000000b1';
  v_key_b uuid := '4a000000-0000-4000-8000-0000000000b2';
  v_booking_a uuid;
  v_booking_b uuid;
  v_booking_late uuid;
  v_swept integer;
  v_result jsonb;
  v_event public.rental_status_events;
begin
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera, 'start_date', '2035-05-01',
        'end_date', '2035-05-02', 'quantity', 1
      )
    ),
    v_key_a
  )->>'id')::uuid into v_booking_a;

  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000002","role":"authenticated"}',
    true
  );
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera, 'start_date', '2035-05-10',
        'end_date', '2035-05-11', 'quantity', 1
      )
    ),
    v_key_b
  )->>'id')::uuid into v_booking_b;

  -- Lapse the holds on both bookings now; A's sweep may only expire A.
  update public.rentals
     set hold_expires_at = now() - interval '1 minute'
   where id in (v_booking_a, v_booking_b);
  update public.equipment_reservations
     set hold_expires_at = now() - interval '1 minute'
   where rental_id in (v_booking_a, v_booking_b);

  -- Customer A only sweeps their own booking, not customer B's lapsed one.
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  v_swept := public.expire_lapsed_rental_bookings();
  if v_swept <> 1 then
    raise exception 'customer A sweep must expire only their lapsed booking (got %)', v_swept;
  end if;

  if (select status from public.rentals where id = v_booking_a) <> 'expired'
     or (select hold_expires_at from public.rentals where id = v_booking_a) is not null then
    raise exception 'expired booking must clear its hold deadline';
  end if;
  if exists (
    select 1 from public.equipment_reservations
     where rental_id = v_booking_a
       and (status <> 'expired' or hold_expires_at is not null)
  ) then
    raise exception 'expired booking holds must be marked expired and clear expiry';
  end if;
  select * into v_event
    from public.rental_status_events
   where rental_id = v_booking_a
     and from_status = 'pending'
     and to_status = 'expired';
  if v_event.id is null
     or v_event.actor_role <> 'system'
     or v_event.actor_id is not null
     or v_event.note is not null then
    raise exception 'lazy expiry must log a system status event (got %)', v_event;
  end if;

  -- Customer B's lapsed booking was untouched by A's sweep.
  if (select status from public.rentals where id = v_booking_b) <> 'pending' then
    raise exception 'customer A must not expire customer B booking';
  end if;
  if (select count(*) from public.rental_status_events
       where rental_id = v_booking_b and to_status = 'expired') <> 0 then
    raise exception 'customer B booking must not receive an expiry event from A sweep';
  end if;

  -- Repeating the sweep is a no-op.
  if public.expire_lapsed_rental_bookings() <> 0 then
    raise exception 'repeated expiry sweep must expire nothing';
  end if;

  -- A service-role sweep (no subject) expires remaining lapsed bookings.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_swept := public.expire_lapsed_rental_bookings();
  if v_swept <> 1
     or (select status from public.rentals where id = v_booking_b) <> 'expired' then
    raise exception 'service-role sweep must expire customer B lapsed booking (got %)', v_swept;
  end if;

  -- Confirming a lapsed pending booking returns an expired result and marks it
  -- expired as a system actor instead of throwing.
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000002","role":"authenticated"}',
    true
  );
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light, 'start_date', '2035-05-20',
        'end_date', '2035-05-21', 'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-0000000000b4'
  )->>'id')::uuid into v_booking_late;
  update public.rentals
     set hold_expires_at = now() - interval '1 minute'
   where id = v_booking_late;

  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_result := public.transition_rental_booking(
    v_booking_late,
    'confirmed',
    'Trying to confirm late',
    '4b000000-0000-4000-8000-000000000003',
    'admin'
  );
  if (v_result->>'ok')::boolean is not false
     or v_result->>'code' <> 'expired'
     or v_result->>'error' <> 'This booking has expired.' then
    raise exception 'confirming a lapsed pending booking must report expired (got %)', v_result;
  end if;
  if (select status from public.rentals where id = v_booking_late) <> 'expired'
     or (select hold_expires_at from public.rentals where id = v_booking_late) is not null then
    raise exception 'lapsed confirmation must mark the booking expired and clear its hold';
  end if;
  if exists (
    select 1 from public.equipment_reservations
     where rental_id = v_booking_late
       and (status <> 'expired' or hold_expires_at is not null)
  ) then
    raise exception 'lapsed confirmation must expire held reservations';
  end if;
  select * into v_event
    from public.rental_status_events
   where rental_id = v_booking_late
     and from_status = 'pending'
     and to_status = 'expired';
  if v_event.id is null or v_event.actor_role <> 'system' or v_event.actor_id is not null then
    raise exception 'lapsed confirmation expiry must be attributed to system (got %)', v_event;
  end if;
end $$;

-- Status graph, actor rules, notes, and reservation synchronization ------------

do $$
declare
  v_customer_a constant uuid := '4b000000-0000-4000-8000-000000000001';
  v_admin constant uuid := '4b000000-0000-4000-8000-000000000003';
  v_camera constant uuid := '4e000000-0000-4000-8000-000000000001';
  v_light constant uuid := '4e000000-0000-4000-8000-000000000002';
  v_cancel_id uuid;
  v_confirm_id uuid;
  v_ongoing_id uuid;
  v_admin_cancel_id uuid;
  v_result jsonb;
  v_event public.rental_status_events;
  v_actual text;
  v_failed boolean;
begin
  -- Create pending bookings used across this block.
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera, 'start_date', '2035-09-01',
        'end_date', '2035-09-02', 'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-0000000000c1'
  )->>'id')::uuid into v_cancel_id;
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera, 'start_date', '2035-09-05',
        'end_date', '2035-09-06', 'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-0000000000c2'
  )->>'id')::uuid into v_confirm_id;
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light, 'start_date', '2035-09-10',
        'end_date', '2035-09-11', 'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-0000000000c3'
  )->>'id')::uuid into v_ongoing_id;
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_light, 'start_date', '2035-09-15',
        'end_date', '2035-09-16', 'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-0000000000c4'
  )->>'id')::uuid into v_admin_cancel_id;

  -- Customer cancel own pending booking with note.
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  v_result := public.transition_rental_booking(
    v_cancel_id, 'cancelled', '  Customer changed plans  ', null, null
  );
  if (v_result->>'ok')::boolean is not true
     or v_result->'booking'->>'status' <> 'cancelled'
     or v_result->'booking'->>'hold_expires_at' is not null then
    raise exception 'customer cancel must succeed and clear hold expiry (got %)', v_result;
  end if;
  if exists (
    select 1 from public.equipment_reservations
     where rental_id = v_cancel_id
       and (status <> 'cancelled' or hold_expires_at is not null)
  ) then
    raise exception 'cancelling pending must cancel held reservations';
  end if;
  select * into v_event
    from public.rental_status_events
   where rental_id = v_cancel_id
     and from_status = 'pending'
     and to_status = 'cancelled';
  if v_event.id is null
     or v_event.actor_id <> v_customer_a
     or v_event.actor_role <> 'customer'
     or v_event.note <> 'Customer changed plans' then
    raise exception 'customer cancel must log actor and trimmed note (got %)', v_event;
  end if;

  -- Terminal booking has no outgoing transitions, even for an admin.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_failed := false;
  begin
    perform public.transition_rental_booking(
      v_cancel_id, 'confirmed', null, v_admin, 'admin'
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed
     or v_actual <> 'Invalid booking status transition: cancelled to confirmed.' then
    raise exception 'cancelled booking must reject further transitions (got %)', v_actual;
  end if;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );

  -- Customer cannot confirm, only cancel.
  v_failed := false;
  begin
    perform public.transition_rental_booking(v_confirm_id, 'confirmed', null, null, null);
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Customers can only cancel their own bookings.' then
    raise exception 'customer must not confirm their booking (got %)', v_actual;
  end if;

  -- Customer B cannot cancel customer A booking.
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000002","role":"authenticated"}',
    true
  );
  v_failed := false;
  begin
    perform public.transition_rental_booking(v_confirm_id, 'cancelled', null, null, null);
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Booking not found.' then
    raise exception 'customer must not cancel another customer booking (got %)', v_actual;
  end if;

  -- Admin via service role with explicit actor confirms pending booking.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_result := public.transition_rental_booking(
    v_confirm_id, 'CONFIRMED', '  Approved for pickup  ', v_admin, 'admin'
  );
  if (v_result->>'ok')::boolean is not true
     or v_result->'booking'->>'status' <> 'confirmed'
     or v_result->'booking'->>'hold_expires_at' is not null then
    raise exception 'admin confirm must move pending to confirmed and clear hold (got %)', v_result;
  end if;
  if exists (
    select 1 from public.equipment_reservations
     where rental_id = v_confirm_id
       and (status <> 'confirmed' or hold_expires_at is not null)
  ) then
    raise exception 'confirming pending must confirm held reservations and clear expiry';
  end if;
  select * into v_event
    from public.rental_status_events
   where rental_id = v_confirm_id
     and from_status = 'pending'
     and to_status = 'confirmed';
  if v_event.id is null
     or v_event.actor_id <> v_admin
     or v_event.actor_role <> 'admin'
     or v_event.note <> 'Approved for pickup' then
    raise exception 'admin confirmation event must carry actor and note (got %)', v_event;
  end if;

  -- Confirmed -> ongoing -> completed; reservations go confirmed -> out -> released.
  v_result := public.transition_rental_booking(
    v_confirm_id, 'ongoing', null, v_admin, 'admin'
  );
  if (v_result->>'ok')::boolean is not true
     or v_result->'booking'->>'status' <> 'ongoing'
     or exists (
       select 1 from public.equipment_reservations
        where rental_id = v_confirm_id
          and (status <> 'out' or hold_expires_at is not null)
     ) then
    raise exception 'ongoing transition must check out confirmed reservations (got %)', v_result;
  end if;
  v_result := public.transition_rental_booking(
    v_confirm_id, 'completed', 'Returned in good condition', v_admin, 'admin'
  );
  if (v_result->>'ok')::boolean is not true
     or v_result->'booking'->>'status' <> 'completed'
     or exists (
       select 1 from public.equipment_reservations
        where rental_id = v_confirm_id
          and (status <> 'released' or hold_expires_at is not null)
     ) then
    raise exception 'completed transition must release out reservations (got %)', v_result;
  end if;
  if (select count(*) from public.rental_status_events where rental_id = v_confirm_id) <> 4 then
    raise exception 'booking lifecycle must log creation plus every transition';
  end if;
  if not exists (
    select 1 from public.rental_status_events
     where rental_id = v_confirm_id
       and from_status = 'ongoing'
       and to_status = 'completed'
       and actor_role = 'admin'
       and note = 'Returned in good condition'
  ) then
    raise exception 'completed transition must be logged with actor and note';
  end if;

  -- Invalid graph edges.
  v_failed := false;
  begin
    perform public.transition_rental_booking(v_confirm_id, 'cancelled', null, v_admin, 'admin');
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Invalid booking status transition: completed to cancelled.' then
    raise exception 'completed booking must reject cancellation (got %)', v_actual;
  end if;

  -- Confirm a second pending booking for invalid-edge checks.
  v_result := public.transition_rental_booking(
    v_admin_cancel_id, 'confirmed', '', v_admin, 'admin'
  );
  if (v_result->>'ok')::boolean is not true then
    raise exception 'admin confirm fixture failed (got %)', v_result;
  end if;
  select * into v_event
    from public.rental_status_events
   where rental_id = v_admin_cancel_id
     and from_status = 'pending'
     and to_status = 'confirmed';
  if v_event.note is not null then
    raise exception 'blank note must be stored as null (got %)', v_event.note;
  end if;

  v_failed := false;
  begin
    perform public.transition_rental_booking(v_admin_cancel_id, 'expired', null, v_admin, 'admin');
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Invalid booking status transition: confirmed to expired.' then
    raise exception 'confirmed booking must reject expired transition (got %)', v_actual;
  end if;

  v_failed := false;
  begin
    perform public.transition_rental_booking(v_admin_cancel_id, 'pending', null, v_admin, 'admin');
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Invalid booking status transition: confirmed to pending.' then
    raise exception 'confirmed booking must reject pending transition (got %)', v_actual;
  end if;

  -- Admin cancel confirmed booking cancels confirmed reservations.
  v_result := public.transition_rental_booking(
    v_admin_cancel_id, 'cancelled', 'Customer requested admin cancel', v_admin, 'admin'
  );
  if (v_result->>'ok')::boolean is not true
     or exists (
       select 1 from public.equipment_reservations
        where rental_id = v_admin_cancel_id
          and (status <> 'cancelled' or hold_expires_at is not null)
     ) then
    raise exception 'admin cancel confirmed must cancel confirmed reservations (got %)', v_result;
  end if;

  -- Admin confirm -> ongoing; customer cannot cancel an ongoing booking.
  v_result := public.transition_rental_booking(
    v_ongoing_id, 'confirmed', null, v_admin, 'admin'
  );
  v_result := public.transition_rental_booking(
    v_ongoing_id, 'ongoing', null, v_admin, 'admin'
  );
  if (v_result->>'ok')::boolean is not true then
    raise exception 'ongoing fixture failed (got %)', v_result;
  end if;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  v_failed := false;
  begin
    perform public.transition_rental_booking(v_ongoing_id, 'cancelled', null, null, null);
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Invalid booking status transition: ongoing to cancelled.' then
    raise exception 'customer must not cancel an ongoing booking (got %)', v_actual;
  end if;

  -- Pending -> ongoing is not allowed either.
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera, 'start_date', '2035-09-20',
        'end_date', '2035-09-21', 'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-0000000000c5'
  )->>'id')::uuid into v_cancel_id;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_failed := false;
  begin
    perform public.transition_rental_booking(
      v_cancel_id, 'ongoing', null, v_admin, 'admin'
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Invalid booking status transition: pending to ongoing.' then
    raise exception 'pending booking must reject ongoing transition (got %)', v_actual;
  end if;

  -- Actor validation and input validation.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_failed := false;
  begin
    perform public.transition_rental_booking(v_ongoing_id, 'completed', null, null, null);
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Actor is required.' then
    raise exception 'service-role transition without actor must fail (got %)', v_actual;
  end if;

  v_failed := false;
  begin
    perform public.transition_rental_booking(
      v_ongoing_id, 'completed', null, v_admin, 'system'
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Invalid actor role.' then
    raise exception 'system role must not be supplied to transition RPC (got %)', v_actual;
  end if;

  v_failed := false;
  begin
    perform public.transition_rental_booking(
      v_ongoing_id, 'completed', null, v_customer_a, 'admin'
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Actor profile is invalid.' then
    raise exception 'mismatched actor profile role must fail (got %)', v_actual;
  end if;

  v_failed := false;
  begin
    perform public.transition_rental_booking(
      v_ongoing_id, 'nonsense', null, v_admin, 'admin'
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Invalid booking status.' then
    raise exception 'invalid target status must fail (got %)', v_actual;
  end if;

  v_failed := false;
  begin
    perform public.transition_rental_booking(
      v_ongoing_id, 'completed', repeat('x', 501), v_admin, 'admin'
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Note must be 500 characters or fewer.' then
    raise exception 'overlong note must fail (got %)', v_actual;
  end if;

  v_failed := false;
  begin
    perform public.transition_rental_booking(
      '4a000000-0000-4000-8000-0000000000ff', 'cancelled', null, v_admin, 'admin'
    );
  exception
    when others then
      v_failed := true;
      v_actual := sqlerrm;
  end;
  if not v_failed or v_actual <> 'Booking not found.' then
    raise exception 'unknown booking transition must fail (got %)', v_actual;
  end if;

  -- Admin authenticated path (auth.uid) works too.
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated"}',
    true
  );
  select (public.submit_rental_booking(
    jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_camera, 'start_date', '2035-09-28',
        'end_date', '2035-09-29', 'quantity', 1
      )
    ),
    '4a000000-0000-4000-8000-0000000000c7'
  )->>'id')::uuid into v_cancel_id;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"4b000000-0000-4000-8000-000000000003","role":"authenticated","app_metadata":{"role":"admin"}}',
    true
  );
  v_result := public.transition_rental_booking(
    v_cancel_id, 'cancelled', 'Admin JWT cancel', null, null
  );
  if (v_result->>'ok')::boolean is not true then
    raise exception 'admin JWT transition must succeed (got %)', v_result;
  end if;
  select * into v_event
    from public.rental_status_events
   where rental_id = v_cancel_id
     and from_status = 'pending'
     and to_status = 'cancelled';
  if v_event.actor_role <> 'admin'
     or v_event.actor_id is distinct from v_admin
     or v_event.note <> 'Admin JWT cancel' then
    raise exception 'admin JWT transition must log admin actor (got %)', v_event;
  end if;
end $$;

-- Event append-only triggers, RLS, grants, and cascade ------------------------

reset role;

do $$
declare
  v_target_rental uuid;
  v_events bigint;
  v_reservations bigint;
begin
  select rental_id into v_target_rental
    from public.rental_status_events
   where actor_role = 'system'
   limit 1;

  begin
    update public.rental_status_events
       set note = 'tampered'
     where rental_id = v_target_rental;
    raise exception 'updating a status event must fail';
  exception
    when raise_exception then
      if sqlerrm = 'updating a status event must fail' then raise; end if;
      if sqlerrm <> 'Rental status events are append-only.' then
        raise exception 'unexpected error updating status event: %', sqlerrm;
      end if;
    when insufficient_privilege then null;
  end;

  begin
    delete from public.rental_status_events
     where rental_id = v_target_rental;
    raise exception 'deleting a status event must fail';
  exception
    when raise_exception then
      if sqlerrm = 'deleting a status event must fail' then raise; end if;
      if sqlerrm <> 'Rental status events are append-only.' then
        raise exception 'unexpected error deleting status event: %', sqlerrm;
      end if;
    when insufficient_privilege then null;
  end;

  -- Deleting a booking still cascades its events and reservations.
  reset role;
  delete from public.rentals where id = v_target_rental;
  select count(*) into v_events
    from public.rental_status_events
   where rental_id = v_target_rental;
  select count(*) into v_reservations
    from public.equipment_reservations
   where rental_id = v_target_rental;
  if v_events <> 0 or v_reservations <> 0 then
    raise exception 'deleting a booking must cascade status events and reservations (got % / %)',
      v_events, v_reservations;
  end if;
end $$;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"4b000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"customer"}}',
  true
);

do $$
declare
  v_customer_a constant uuid := '4b000000-0000-4000-8000-000000000001';
  v_customer_b constant uuid := '4b000000-0000-4000-8000-000000000002';
  v_other_rental uuid;
  v_visible bigint;
  v_total bigint;
begin
  select rental_id into v_other_rental
    from public.rental_status_events e
    join public.rentals r on r.id = e.rental_id
   where r.customer_id = v_customer_b
   limit 1;

  select count(*) into v_total from public.rental_status_events;
  select count(*) into v_visible
    from public.rental_status_events e
    join public.rentals r on r.id = e.rental_id
   where r.customer_id = v_customer_a;

  if v_total <> v_visible then
    raise exception 'customer A must only see their own status events';
  end if;
  if exists (
    select 1 from public.rental_status_events
     where rental_id = v_other_rental
  ) then
    raise exception 'customer A must not see customer B status events';
  end if;

  begin
    insert into public.rental_status_events (
      rental_id, from_status, to_status, actor_role
    )
    values (v_other_rental, 'pending', 'confirmed', 'customer');
    raise exception 'customers must not insert status events';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update public.rental_status_events set note = 'x';
    raise exception 'customers must not update status events';
  exception
    when insufficient_privilege then null;
  end;
end $$;

select set_config(
  'request.jwt.claims',
  '{"sub":"4b000000-0000-4000-8000-000000000003","role":"authenticated","app_metadata":{"role":"admin"}}',
  true
);

do $$
declare
  v_customer_b constant uuid := '4b000000-0000-4000-8000-000000000002';
  v_other_rental uuid;
begin
  select rental_id into v_other_rental
    from public.rental_status_events e
    join public.rentals r on r.id = e.rental_id
   where r.customer_id = v_customer_b
   limit 1;
  if not exists (
    select 1 from public.rental_status_events where rental_id = v_other_rental
  ) then
    raise exception 'admin must read every customer status event';
  end if;
end $$;

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform count(*) from public.rental_status_events;
    raise exception 'anon must not read status events';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.submit_rental_booking('[]'::jsonb, gen_random_uuid());
    raise exception 'anon must not call submit_rental_booking';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.transition_rental_booking(
      gen_random_uuid(), 'cancelled', null, null, null
    );
    raise exception 'anon must not call transition_rental_booking';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.expire_lapsed_rental_bookings();
    raise exception 'anon must not call expire_lapsed_rental_bookings';
  exception
    when insufficient_privilege then null;
  end;
end $$;

reset role;
