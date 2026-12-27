-- Atomic reservation logic for a whole Equipment selection.
--
-- `equipment_selection_allocation` holds the exact distinct-unit assignment
-- shared by the customer-safe availability RPC and the write RPCs. Public
-- availability strips unit ids; the reservation wrappers allocate every
-- requested unit slot in one transaction under an Equipment row lock, so two
-- competing confirmations for the same limited stock cannot both succeed.
--
-- `hold_equipment_selection` creates held reservations for a complete booking
-- selection (with expiry), while `confirm_equipment_selection` allocates and
-- confirms the complete selection directly. Both reject archived/unknown
-- Equipment, clean up lapsed holds first, and roll back all lines if any line
-- cannot be assigned a distinct available unit.

create function public.equipment_selection_allocation(
  p_equipment_id uuid,
  p_lines jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_line_count integer;
  v_line_indexes integer[];
  v_line_from timestamptz[];
  v_line_to timestamptz[];
  v_line_qty integer[];
  v_line_available integer[];
  v_line_adj jsonb[];
  v_total integer;
  v_unit_ids uuid[];
  v_unit_count integer;
  v_slot_count integer := 0;
  v_slot_adj jsonb[];
  v_feasible boolean := true;
  v_match_unit integer[];
  v_match_slot integer[];
  v_parent_unit integer[];
  v_queue integer[];
  v_head integer;
  v_tail integer;
  v_current_slot integer;
  v_candidate integer;
  v_free_unit integer;
  v_augment_unit integer;
  v_augment_slot integer;
  v_previous_unit integer;
  v_candidate_text text;
  v_candidates jsonb;
  v_line_units jsonb;
  v_result_lines jsonb := '[]'::jsonb;
  v_i integer;
  v_k integer;
  v_pos integer := 0;
  v_count integer;
begin
  if p_equipment_id is null then
    raise exception 'Equipment is required.';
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
        line_index integer,
        reserved_from timestamptz,
        reserved_to timestamptz,
        quantity integer
      )
     where x.line_index is null
        or x.line_index < 0
        or x.reserved_from is null
        or x.reserved_to is null
        or x.reserved_to <= x.reserved_from
        or x.quantity is null
        or x.quantity < 1
        or x.quantity > 99
  ) then
    raise exception 'Each line needs an index, quantity between 1 and 99, and a non-empty reservation window.';
  end if;

  select
    array_agg(x.line_index order by x.line_index),
    array_agg(x.reserved_from order by x.line_index),
    array_agg(x.reserved_to order by x.line_index),
    array_agg(x.quantity order by x.line_index)
  into
    v_line_indexes,
    v_line_from,
    v_line_to,
    v_line_qty
  from jsonb_to_recordset(p_lines) as x(
    line_index integer,
    reserved_from timestamptz,
    reserved_to timestamptz,
    quantity integer
  );

  v_line_count := array_length(v_line_indexes, 1);
  if (
    select count(distinct idx)
      from unnest(v_line_indexes) as ids(idx)
  ) <> v_line_count then
    raise exception 'Line indexes must be unique.';
  end if;

  select
    count(*)::integer,
    coalesce(
      array_agg(u.id order by u.id) filter (where u.status = 'available'),
      '{}'::uuid[]
    )
  into v_total, v_unit_ids
  from public.equipment_units u
  where u.equipment_id = p_equipment_id;
  v_unit_count := coalesce(array_length(v_unit_ids, 1), 0);

  v_line_available := array_fill(0, array[v_line_count]);
  if v_unit_count > 0 then
    for v_i in 1..v_line_count loop
      select count(*)::integer
        into v_count
        from unnest(v_unit_ids) as v_unit(unit_id)
       where not exists (
         select 1
           from public.equipment_reservations r
          where r.equipment_unit_id = v_unit.unit_id
            and r.status in ('held', 'confirmed', 'out')
            and (r.status <> 'held' or r.hold_expires_at > now())
            and tstzrange(r.reserved_from, r.reserved_to, '[)')
                && tstzrange(v_line_from[v_i], v_line_to[v_i], '[)')
       );
      v_line_available[v_i] := v_count;
    end loop;
  end if;

  for v_i in 1..v_line_count loop
    if v_line_available[v_i] < v_line_qty[v_i] then
      v_feasible := false;
    end if;
    v_slot_count := v_slot_count + v_line_qty[v_i];
  end loop;

  if v_feasible and v_slot_count > v_unit_count then
    v_feasible := false;
  end if;

  if v_feasible then
    v_line_adj := array_fill('[]'::jsonb, array[v_line_count]);
    for v_i in 1..v_line_count loop
      select coalesce(jsonb_agg(v_unit.ord::integer order by v_unit.ord), '[]'::jsonb)
        into v_candidates
        from unnest(v_unit_ids) with ordinality as v_unit(unit_id, ord)
       where not exists (
         select 1
           from public.equipment_reservations r
          where r.equipment_unit_id = v_unit.unit_id
            and r.status in ('held', 'confirmed', 'out')
            and (r.status <> 'held' or r.hold_expires_at > now())
            and tstzrange(r.reserved_from, r.reserved_to, '[)')
                && tstzrange(v_line_from[v_i], v_line_to[v_i], '[)')
       );
      v_line_adj[v_i] := v_candidates;
      if jsonb_array_length(v_line_adj[v_i]) = 0 then
        v_feasible := false;
        exit;
      end if;
    end loop;
  end if;

  if v_feasible then
    v_slot_adj := array_fill('[]'::jsonb, array[v_slot_count]);
    for v_i in 1..v_line_count loop
      for v_k in 1..v_line_qty[v_i] loop
        v_pos := v_pos + 1;
        v_slot_adj[v_pos] := v_line_adj[v_i];
      end loop;
    end loop;

    -- Kuhn's augmenting-path matching between requested quantity slots and
    -- available physical units. Both sides are bounded by the selection cap
    -- and current available units.
    v_match_unit := array_fill(0, array[v_unit_count]);
    v_match_slot := array_fill(0, array[v_slot_count]);

    for v_i in 1..v_slot_count loop
      v_parent_unit := array_fill(0, array[v_unit_count]);
      v_queue := array_fill(0, array[v_slot_count]);
      v_head := 1;
      v_tail := 1;
      v_queue[1] := v_i;
      v_free_unit := 0;

      while v_head <= v_tail and v_free_unit = 0 loop
        v_current_slot := v_queue[v_head];
        v_head := v_head + 1;

        for v_candidate_text in
          select e.value
            from jsonb_array_elements_text(v_slot_adj[v_current_slot]) as e(value)
        loop
          v_candidate := v_candidate_text::integer;
          if v_parent_unit[v_candidate] = 0 then
            v_parent_unit[v_candidate] := v_current_slot;
            if v_match_unit[v_candidate] = 0 then
              v_free_unit := v_candidate;
              exit;
            end if;
            v_tail := v_tail + 1;
            v_queue[v_tail] := v_match_unit[v_candidate];
          end if;
        end loop;
      end loop;

      if v_free_unit = 0 then
        v_feasible := false;
        exit;
      end if;

      v_augment_unit := v_free_unit;
      loop
        v_augment_slot := v_parent_unit[v_augment_unit];
        v_previous_unit := v_match_slot[v_augment_slot];
        v_match_slot[v_augment_slot] := v_augment_unit;
        v_match_unit[v_augment_unit] := v_augment_slot;
        exit when v_previous_unit = 0;
        v_augment_unit := v_previous_unit;
      end loop;
    end loop;
  end if;

  v_pos := 0;
  for v_i in 1..v_line_count loop
    v_line_units := '[]'::jsonb;
    if v_feasible then
      for v_k in 1..v_line_qty[v_i] loop
        v_pos := v_pos + 1;
        if coalesce(v_match_slot[v_pos], 0) = 0 then
          v_feasible := false;
          exit;
        end if;
        v_line_units := v_line_units
          || to_jsonb(v_unit_ids[v_match_slot[v_pos]]);
      end loop;
    end if;
    if not v_feasible then
      v_line_units := '[]'::jsonb;
    end if;
    v_result_lines := v_result_lines || jsonb_build_object(
      'index', v_line_indexes[v_i],
      'available', v_line_available[v_i],
      'units', v_line_units
    );
  end loop;

  return jsonb_build_object(
    'total', v_total,
    'feasible', v_feasible,
    'lines', v_result_lines
  );
end;
$$;

comment on function public.equipment_selection_allocation(uuid, jsonb) is
  'Internal exact distinct-unit assignment for one equipment model: total, feasible flag, and per-line available counts with assigned unit ids when feasible. Never exposed to customers.';

revoke execute on function public.equipment_selection_allocation(uuid, jsonb)
  from public, anon, authenticated, service_role;

-- Customer-safe selection availability now uses the shared allocation helper
-- and strips unit ids from the public response.
create or replace function public.equipment_selection_availability(
  p_equipment_id uuid,
  p_lines jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_allocation jsonb;
  v_public_lines jsonb;
begin
  v_allocation := public.equipment_selection_allocation(p_equipment_id, p_lines);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'index', (line->>'index')::integer,
        'available', (line->>'available')::integer
      )
      order by ord
    ),
    '[]'::jsonb
  )
    into v_public_lines
    from jsonb_array_elements(v_allocation->'lines') with ordinality as t(line, ord);

  return jsonb_build_object(
    'total', v_allocation->'total',
    'feasible', v_allocation->'feasible',
    'lines', v_public_lines
  );
end;
$$;

comment on function public.equipment_selection_availability(uuid, jsonb) is
  'Customer-safe availability for a whole cart selection on one equipment model: per-line available counts and whether all requested quantities fit distinct available units together.';

revoke execute on function public.equipment_selection_availability(uuid, jsonb)
  from public, anon;
grant execute on function public.equipment_selection_availability(uuid, jsonb)
  to authenticated, service_role;

-- Internal atomic writer. Locks the target equipment rows in sorted order to
-- serialize competing allocations, cleans up lapsed holds, validates exact
-- assignment, and inserts every reservation in one transaction.
create function public.reserve_equipment_selection_internal(
  p_source_type text,
  p_source_id uuid,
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
  if p_source_type is null or p_source_type not in ('rental', 'service_booking') then
    raise exception 'Source type must be rental or service_booking.';
  end if;
  if p_source_id is null then
    raise exception 'Source id is required.';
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
  -- cannot deadlock while it stops the same source from racing onto two models.
  perform pg_advisory_xact_lock(
    hashtextextended('equipment_selection:' || p_source_type || ':' || p_source_id::text, 0)
  );

  -- Free lapsed holds that touch the target models or the same booking
  -- before matching, so neither allocation nor the active-source check sees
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
       or (r.source_type = p_source_type and r.source_id = p_source_id)
     );

  if exists (
    select 1
      from public.equipment_reservations r
     where r.source_type = p_source_type
       and r.source_id = p_source_id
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
          equipment_unit_id, source_type, source_id,
          reserved_from, reserved_to, status, hold_expires_at
        )
        select
          a.unit_id,
          p_source_type,
          p_source_id,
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

comment on function public.reserve_equipment_selection_internal(text, uuid, jsonb, text, timestamptz) is
  'Internal atomic whole-selection reservation writer: locks target equipment, cleans lapsed holds, assigns exact distinct units, and inserts all held or confirmed rows in one transaction.';

revoke execute on function public.reserve_equipment_selection_internal(text, uuid, jsonb, text, timestamptz)
  from public, anon, authenticated, service_role;

create function public.hold_equipment_selection(
  p_source_type text,
  p_source_id uuid,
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
    p_source_type,
    p_source_id,
    p_lines,
    'held',
    p_hold_expires_at
  );
end;
$$;

comment on function public.hold_equipment_selection(text, uuid, jsonb, timestamptz) is
  'Atomically allocate distinct available units for a whole booking selection and create held reservations with one expiry.';

revoke execute on function public.hold_equipment_selection(text, uuid, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.hold_equipment_selection(text, uuid, jsonb, timestamptz)
  to service_role;

create function public.confirm_equipment_selection(
  p_source_type text,
  p_source_id uuid,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.reserve_equipment_selection_internal(
    p_source_type,
    p_source_id,
    p_lines,
    'confirmed',
    null
  );
end;
$$;

comment on function public.confirm_equipment_selection(text, uuid, jsonb) is
  'Atomically allocate distinct available units for a whole booking selection and create confirmed reservations, preventing competing confirmations from claiming the same stock.';

revoke execute on function public.confirm_equipment_selection(text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.confirm_equipment_selection(text, uuid, jsonb)
  to service_role;
