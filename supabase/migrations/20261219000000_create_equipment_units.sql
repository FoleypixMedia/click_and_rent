-- Physical equipment units and their lifecycle log.
--
-- `equipment` is the rentable model/SKU. Each physical item is an
-- `equipment_units` row identified by its required, unique manufacturer
-- serial number and carries a lifecycle status. `equipment.stock` is derived:
-- it always equals the number of `available` units for that model, kept honest
-- by a trigger so the customer catalogue keeps reading `equipment.stock`.
--
-- Every registration and status change is appended to
-- `equipment_unit_events` by a trigger, so no write path can skip the log.
-- Writes go through the RPC functions below (service role only), which pass
-- the acting admin in transaction-local settings for the trigger to read.

-- Physical units -------------------------------------------------------------

create table public.equipment_units (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  serial_number text not null unique
    check (char_length(btrim(serial_number)) between 1 and 100),
  status text not null default 'available'
    check (status in ('available', 'rented', 'maintenance', 'damaged', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.equipment_units is
  'Each physical equipment unit, identified by its unique serial number. Status drives inventory availability; serials are what rentals and damage reports reference.';

comment on column public.equipment_units.serial_number is
  'Required unique manufacturer serial; the unit identifier shown to admins and used on rental/damage records.';

create index equipment_units_equipment_id_idx
  on public.equipment_units (equipment_id);

create trigger equipment_units_touch_updated_at
  before update on public.equipment_units
  for each row
  execute function public.touch_updated_at();

-- Lifecycle log --------------------------------------------------------------

create table public.equipment_unit_events (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.equipment_units (id) on delete cascade,
  from_status text
    check (from_status in ('available', 'rented', 'maintenance', 'damaged', 'retired')),
  to_status text not null
    check (to_status in ('available', 'rented', 'maintenance', 'damaged', 'retired')),
  note text check (note is null or char_length(note) <= 500),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null,
  created_at timestamptz not null default now()
);

comment on table public.equipment_unit_events is
  'Append-only lifecycle log for equipment units (registered + status changes). Written by trigger only.';

comment on column public.equipment_unit_events.from_status is
  'Previous status; null on the registration event.';

create index equipment_unit_events_unit_id_idx
  on public.equipment_unit_events (unit_id, created_at desc);

create index equipment_unit_events_created_at_idx
  on public.equipment_unit_events (created_at desc);

-- Triggers -------------------------------------------------------------------

-- Record every registration and status change. Actor details come from
-- transaction-local settings set by the RPC functions below; direct SQL writes
-- fall back to "System".
create function public.log_equipment_unit_event()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_actor_name text;
  v_note text;
begin
  v_actor_id := nullif(current_setting('app.actor_id', true), '')::uuid;
  v_actor_name := coalesce(
    nullif(current_setting('app.actor_name', true), ''),
    'System'
  );

  if tg_op = 'INSERT' then
    insert into public.equipment_unit_events (
      unit_id, from_status, to_status, note, actor_id, actor_name
    )
    values (new.id, null, new.status, null, v_actor_id, v_actor_name);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    v_note := nullif(current_setting('app.unit_change_note', true), '');
    insert into public.equipment_unit_events (
      unit_id, from_status, to_status, note, actor_id, actor_name
    )
    values (new.id, old.status, new.status, v_note, v_actor_id, v_actor_name);
  end if;

  return new;
end;
$$;

create trigger equipment_units_log_event
  after insert or update of status on public.equipment_units
  for each row
  execute function public.log_equipment_unit_event();

-- Keep equipment.stock equal to the number of available units for that model.
create function public.sync_equipment_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_equipment_id uuid;
begin
  if tg_op = 'DELETE' then
    v_equipment_id := old.equipment_id;
  else
    v_equipment_id := new.equipment_id;
  end if;

  update public.equipment e
     set stock = (
       select count(*)::integer
         from public.equipment_units u
        where u.equipment_id = v_equipment_id
          and u.status = 'available'
     )
   where e.id = v_equipment_id;

  return null;
end;
$$;

create trigger equipment_units_sync_stock
  after insert or update of status or delete on public.equipment_units
  for each row
  execute function public.sync_equipment_stock();

-- Backfill: turn each existing equipment row's stock count into that many
-- available units. The first unit keeps the model's recorded serial; extra
-- units get a provisional suffix (SERIAL-2, SERIAL-3, …) that admins can
-- correct from the View modal. The triggers above log a registration event
-- per unit ("System") and keep equipment.stock at the same value.
insert into public.equipment_units (equipment_id, serial_number)
select e.id,
       case
         when gs.n = 1 then e.serial_number
         else left(
           e.serial_number,
           greatest(1, 100 - char_length('-' || gs.n::text))
         ) || '-' || gs.n::text
       end
  from public.equipment e
 cross join lateral generate_series(1, e.stock) as gs(n)
 where e.stock > 0;

-- A zero-stock model still has a recorded serial worth keeping: one retired
-- unit preserves it without changing available stock.
insert into public.equipment_units (equipment_id, serial_number, status)
select e.id, e.serial_number, 'retired'
  from public.equipment e
 where e.stock = 0;

-- From here on serial numbers live on physical units, not the model.
alter table public.equipment drop column serial_number;

-- RPC entrypoints (service role only) ----------------------------------------

create function public.register_equipment_unit(
  p_equipment_id uuid,
  p_serial_number text,
  p_actor_id uuid,
  p_actor_name text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_unit public.equipment_units;
  v_serial text;
begin
  v_serial := btrim(coalesce(p_serial_number, ''));
  if v_serial = '' then
    raise exception 'Serial number is required.';
  end if;
  if char_length(v_serial) > 100 then
    raise exception 'Serial number must be 100 characters or fewer.';
  end if;

  perform set_config('app.actor_id', coalesce(p_actor_id::text, ''), true);
  perform set_config(
    'app.actor_name',
    coalesce(nullif(btrim(p_actor_name), ''), 'Admin'),
    true
  );
  perform set_config('app.unit_change_note', '', true);

  insert into public.equipment_units (equipment_id, serial_number)
  values (p_equipment_id, v_serial)
  returning * into v_unit;

  perform set_config('app.actor_id', '', true);
  perform set_config('app.actor_name', '', true);

  return to_jsonb(v_unit);
end;
$$;

comment on function public.register_equipment_unit(uuid, text, uuid, text) is
  'Register one physical unit by serial number for an equipment model; logs the registration event.';

create function public.update_equipment_unit_serial(
  p_unit_id uuid,
  p_serial_number text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_unit public.equipment_units;
  v_serial text;
begin
  select * into v_unit
    from public.equipment_units
   where id = p_unit_id
   for update;

  if not found then
    raise exception 'Unit not found.';
  end if;

  v_serial := btrim(coalesce(p_serial_number, ''));
  if v_serial = '' then
    raise exception 'Serial number is required.';
  end if;
  if char_length(v_serial) > 100 then
    raise exception 'Serial number must be 100 characters or fewer.';
  end if;

  update public.equipment_units
     set serial_number = v_serial
   where id = p_unit_id
  returning * into v_unit;

  return to_jsonb(v_unit);
end;
$$;

comment on function public.update_equipment_unit_serial(uuid, text) is
  'Correct the serial number of a physical unit; not a lifecycle change, so no event is logged.';

create function public.change_equipment_unit_status(
  p_unit_id uuid,
  p_status text,
  p_note text,
  p_actor_id uuid,
  p_actor_name text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_unit public.equipment_units;
  v_note text;
begin
  if p_status is null
     or p_status not in ('available', 'rented', 'maintenance', 'damaged', 'retired') then
    raise exception 'Invalid unit status.';
  end if;

  select * into v_unit
    from public.equipment_units
   where id = p_unit_id
   for update;

  if not found then
    raise exception 'Unit not found.';
  end if;

  if v_unit.status = p_status then
    raise exception 'Status is unchanged.';
  end if;

  v_note := nullif(btrim(p_note), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Note must be 500 characters or fewer.';
  end if;

  perform set_config('app.actor_id', coalesce(p_actor_id::text, ''), true);
  perform set_config(
    'app.actor_name',
    coalesce(nullif(btrim(p_actor_name), ''), 'Admin'),
    true
  );
  perform set_config('app.unit_change_note', coalesce(v_note, ''), true);

  update public.equipment_units
     set status = p_status
   where id = p_unit_id
  returning * into v_unit;

  perform set_config('app.actor_id', '', true);
  perform set_config('app.actor_name', '', true);
  perform set_config('app.unit_change_note', '', true);

  return to_jsonb(v_unit);
end;
$$;

comment on function public.change_equipment_unit_status(uuid, text, text, uuid, text) is
  'Change one unit status; the trigger logs from → to with actor and optional note.';

-- Triggers do not need EXECUTE, and the RPCs must not be callable over the API
-- by clients; the server actions call them through the service-role client.
revoke execute on function public.log_equipment_unit_event()
  from public, anon, authenticated;
revoke execute on function public.sync_equipment_stock()
  from public, anon, authenticated;
revoke execute on function public.register_equipment_unit(uuid, text, uuid, text)
  from public, anon, authenticated;
revoke execute on function public.update_equipment_unit_serial(uuid, text)
  from public, anon, authenticated;
revoke execute on function public.change_equipment_unit_status(uuid, text, text, uuid, text)
  from public, anon, authenticated;

grant execute on function public.register_equipment_unit(uuid, text, uuid, text)
  to service_role;
grant execute on function public.update_equipment_unit_serial(uuid, text)
  to service_role;
grant execute on function public.change_equipment_unit_status(uuid, text, text, uuid, text)
  to service_role;

-- Row Level Security ---------------------------------------------------------

alter table public.equipment_units enable row level security;
alter table public.equipment_unit_events enable row level security;

-- Admins read units and the lifecycle log. The customer catalogue only needs
-- the derived `equipment.stock`, which is already exposed by equipment RLS.
create policy equipment_units_select_admin
  on public.equipment_units
  for select
  to authenticated
  using ((select public.is_admin()));

create policy equipment_unit_events_select_admin
  on public.equipment_unit_events
  for select
  to authenticated
  using ((select public.is_admin()));

-- No insert/update/delete policies: writes go through the service-role RPCs.
revoke all on public.equipment_units from anon, authenticated;
revoke all on public.equipment_unit_events from anon, authenticated;

grant select on public.equipment_units to authenticated;
grant select on public.equipment_unit_events to authenticated;

grant all on public.equipment_units to service_role;
grant all on public.equipment_unit_events to service_role;
