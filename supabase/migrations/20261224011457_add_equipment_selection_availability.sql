-- SCRUM-29: customer-safe validation of a whole cart selection for one
-- equipment model.
--
-- Aggregate per-window counts are not sufficient to prove a selection can be
-- booked together: two overlapping lines can each have one unit available and
-- still both depend on the same physical unit because the other unit is
-- reserved in each line's non-overlapping tail. This RPC builds the exact
-- bipartite assignment between requested quantity slots and available units
-- and returns only per-line counts plus a feasibility flag, never reservation
-- or unit rows.

create function public.equipment_selection_availability(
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

  for v_i in 1..v_line_count loop
    v_result_lines := v_result_lines || jsonb_build_object(
      'index', v_line_indexes[v_i],
      'available', v_line_available[v_i]
    );
  end loop;

  return jsonb_build_object(
    'total', v_total,
    'feasible', v_feasible,
    'lines', v_result_lines
  );
end;
$$;

comment on function public.equipment_selection_availability(uuid, jsonb) is
  'Customer-safe availability for a whole cart selection on one equipment model: per-line available counts and whether all requested quantities fit distinct available units together.';

revoke execute on function public.equipment_selection_availability(uuid, jsonb)
  from public, anon;
grant execute on function public.equipment_selection_availability(uuid, jsonb)
  to authenticated, service_role;
