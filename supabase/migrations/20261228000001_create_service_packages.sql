-- Media service packages: admin-managed bundles of package-owned services and
-- shared-equipment requirements (Scrum 33).
--
-- A service package has one admin-entered total price and an active flag. It
-- never hard-deletes; deactivation hides it from customers. Included services
-- are package-owned rows (not a separate services catalogue), while equipment
-- requirements reference existing Equipment models + quantities so future
-- service bookings share the same unit reservation ledger as rentals.

-- Tables ----------------------------------------------------------------------

create table public.service_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint service_packages_name_check
    check (
      char_length(btrim(name)) between 1 and 100
      and btrim(name) = name
    ),
  price numeric(12,2) not null
    constraint service_packages_price_check
    check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.service_packages is
  'Admin-managed service package bundles. Deactivate via active = false; do not hard-delete.';

create unique index service_packages_name_lower_key
  on public.service_packages (lower(name));

create trigger service_packages_touch_updated_at
  before update on public.service_packages
  for each row
  execute function public.touch_updated_at();

create table public.service_package_services (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null
    references public.service_packages (id) on delete cascade,
  title text not null
    constraint service_package_services_title_check
    check (
      char_length(btrim(title)) between 1 and 100
      and btrim(title) = title
    ),
  description text
    constraint service_package_services_description_check
    check (
      description is null
      or (
        char_length(description) <= 500
        and btrim(description) = description
        and btrim(description) <> ''
      )
    ),
  sort_order integer not null
    constraint service_package_services_sort_order_check
    check (sort_order >= 0),
  created_at timestamptz not null default now(),
  constraint service_package_services_package_sort_key
    unique (package_id, sort_order)
);

comment on table public.service_package_services is
  'Ordered service inclusions owned by one service package.';

create index service_package_services_package_idx
  on public.service_package_services (package_id);

create table public.service_package_equipment (
  package_id uuid not null
    references public.service_packages (id) on delete cascade,
  equipment_id uuid not null
    references public.equipment (id) on delete restrict,
  quantity integer not null
    constraint service_package_equipment_quantity_check
    check (quantity >= 1),
  sort_order integer not null
    constraint service_package_equipment_sort_order_check
    check (sort_order >= 0),
  created_at timestamptz not null default now(),
  primary key (package_id, equipment_id),
  constraint service_package_equipment_package_sort_key
    unique (package_id, sort_order)
);

comment on table public.service_package_equipment is
  'Ordered Equipment model + required quantity links for a service package; shares equipment inventory with rentals.';

create index service_package_equipment_equipment_idx
  on public.service_package_equipment (equipment_id);

-- Input validation helper -----------------------------------------------------

-- Shared by create/update. Validates and normalizes package fields, service
-- lines, and equipment requirements without writing. Not callable over the API.
create function public.validate_service_package_input(
  p_name text,
  p_price numeric,
  p_active boolean,
  p_services jsonb,
  p_equipment jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_elem jsonb;
  v_title text;
  v_description text;
  v_services jsonb := '[]'::jsonb;
  v_equipment jsonb := '[]'::jsonb;
  v_equipment_ids uuid[] := '{}'::uuid[];
  v_equipment_id_text text;
  v_equipment_id uuid;
  v_quantity_text text;
  v_quantity integer;
begin
  if p_name is null then
    raise exception 'Name is required.';
  end if;
  v_name := btrim(p_name);
  if v_name = '' then
    raise exception 'Name is required.';
  end if;
  if char_length(v_name) > 100 then
    raise exception 'Name must be 100 characters or fewer.';
  end if;

  if p_price is null then
    raise exception 'Price is required.';
  end if;
  if p_price < 0 then
    raise exception 'Price must be 0 or greater.';
  end if;
  if p_price <> round(p_price, 2) then
    raise exception 'Price must have at most 2 decimal places.';
  end if;
  if p_price > 9999999999.99 then
    raise exception 'Price is too large.';
  end if;

  if p_active is null then
    raise exception 'Active state is required.';
  end if;

  if p_services is null or jsonb_typeof(p_services) <> 'array' then
    raise exception 'Included services must be a JSON array.';
  end if;
  if jsonb_array_length(p_services) < 1 then
    raise exception 'Include at least one service.';
  end if;

  for v_elem in select value from jsonb_array_elements(p_services) loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'Each included service needs a title.';
    end if;
    if not (v_elem ? 'title') or jsonb_typeof(v_elem->'title') <> 'string' then
      raise exception 'Service title is required.';
    end if;
    v_title := btrim(v_elem->>'title');
    if v_title = '' then
      raise exception 'Service title is required.';
    end if;
    if char_length(v_title) > 100 then
      raise exception 'Service title must be 100 characters or fewer.';
    end if;

    if v_elem ? 'description'
       and jsonb_typeof(v_elem->'description') not in ('string', 'null') then
      raise exception 'Service description must be 500 characters or fewer.';
    end if;
    v_description := nullif(btrim(coalesce(v_elem->>'description', '')), '');
    if v_description is not null and char_length(v_description) > 500 then
      raise exception 'Service description must be 500 characters or fewer.';
    end if;

    v_services := v_services || jsonb_build_array(
      jsonb_build_object(
        'title', v_title,
        'description', v_description
      )
    );
  end loop;

  if p_equipment is null or jsonb_typeof(p_equipment) <> 'array' then
    raise exception 'Equipment requirements must be a JSON array.';
  end if;
  if jsonb_array_length(p_equipment) < 1 then
    raise exception 'Include at least one equipment requirement.';
  end if;

  for v_elem in select value from jsonb_array_elements(p_equipment) loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'Each equipment requirement needs an equipment id and quantity.';
    end if;

    if not (v_elem ? 'equipment_id')
       or jsonb_typeof(v_elem->'equipment_id') <> 'string' then
      raise exception 'Each equipment requirement needs a valid equipment id.';
    end if;
    v_equipment_id_text := v_elem->>'equipment_id';
    if v_equipment_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Each equipment requirement needs a valid equipment id.';
    end if;
    v_equipment_id := v_equipment_id_text::uuid;

    if v_equipment_id = any(v_equipment_ids) then
      raise exception 'Each equipment model can appear only once in a service package.';
    end if;

    v_quantity_text := v_elem->>'quantity';
    if v_quantity_text is null or v_quantity_text !~ '^[1-9][0-9]{0,8}$' then
      raise exception 'Each equipment quantity must be a whole number of at least 1.';
    end if;
    v_quantity := v_quantity_text::integer;

    v_equipment_ids := array_append(v_equipment_ids, v_equipment_id);
    v_equipment := v_equipment || jsonb_build_array(
      jsonb_build_object(
        'equipment_id', v_equipment_id,
        'quantity', v_quantity
      )
    );
  end loop;

  return jsonb_build_object(
    'name', v_name,
    'price', p_price,
    'active', p_active,
    'services', v_services,
    'equipment', v_equipment
  );
end;
$$;

comment on function public.validate_service_package_input(text, numeric, boolean, jsonb, jsonb) is
  'Internal validator/normalizer for service package RPC inputs; returns trimmed fields and ordered child rows.';

revoke all on function public.validate_service_package_input(text, numeric, boolean, jsonb, jsonb)
  from public, anon, authenticated, service_role;

-- Atomic service package writes ------------------------------------------------

create function public.create_service_package(
  p_name text,
  p_price numeric,
  p_active boolean,
  p_services jsonb,
  p_equipment jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_input jsonb;
  v_name text;
  v_price numeric;
  v_active boolean;
  v_services jsonb;
  v_equipment jsonb;
  v_equipment_ids uuid[];
  v_expected integer;
  v_locked integer;
  v_package public.service_packages;
begin
  v_input := public.validate_service_package_input(
    p_name, p_price, p_active, p_services, p_equipment
  );
  v_name := v_input->>'name';
  v_price := (v_input->>'price')::numeric;
  v_active := (v_input->>'active')::boolean;
  v_services := v_input->'services';
  v_equipment := v_input->'equipment';

  if exists (
    select 1
      from public.service_packages sp
     where lower(sp.name) = lower(v_name)
  ) then
    raise exception 'A service package with that name already exists.';
  end if;

  select coalesce(array_agg(t.equipment_id order by t.equipment_id), '{}'::uuid[])
    into v_equipment_ids
    from (
      select distinct (x->>'equipment_id')::uuid as equipment_id
        from jsonb_array_elements(v_equipment) x
    ) t;
  v_expected := coalesce(array_length(v_equipment_ids, 1), 0);

  perform e.id
    from public.equipment e
   where e.id = any(v_equipment_ids)
     and not e.archived
   order by e.id
   for share;
  get diagnostics v_locked = row_count;
  if v_locked <> v_expected then
    raise exception 'Equipment not found or archived.';
  end if;

  begin
    insert into public.service_packages (name, price, active)
    values (v_name, v_price, v_active)
    returning * into v_package;
  exception
    when unique_violation then
      raise exception 'A service package with that name already exists.';
  end;

  insert into public.service_package_services (
    package_id, title, description, sort_order
  )
  select
    v_package.id,
    s->>'title',
    s->>'description',
    (t.ord - 1)::integer
  from jsonb_array_elements(v_services) with ordinality as t(s, ord);

  insert into public.service_package_equipment (
    package_id, equipment_id, quantity, sort_order
  )
  select
    v_package.id,
    (x->>'equipment_id')::uuid,
    (x->>'quantity')::integer,
    (t.ord - 1)::integer
  from jsonb_array_elements(v_equipment) with ordinality as t(x, ord);

  return to_jsonb(v_package);
end;
$$;

comment on function public.create_service_package(text, numeric, boolean, jsonb, jsonb) is
  'Atomically create a service package with ordered included services and equipment requirements; rejects archived equipment and duplicate names.';

revoke execute on function public.create_service_package(text, numeric, boolean, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_service_package(text, numeric, boolean, jsonb, jsonb)
  to service_role;

create function public.update_service_package(
  p_package_id uuid,
  p_name text,
  p_price numeric,
  p_active boolean,
  p_services jsonb,
  p_equipment jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_package public.service_packages;
  v_input jsonb;
  v_name text;
  v_price numeric;
  v_active boolean;
  v_services jsonb;
  v_equipment jsonb;
  v_equipment_ids uuid[];
  v_expected integer;
  v_locked integer;
begin
  if p_package_id is null then
    raise exception 'Service package is required.';
  end if;

  select * into v_package
    from public.service_packages
   where id = p_package_id
   for update;
  if not found then
    raise exception 'Service package not found.';
  end if;

  v_input := public.validate_service_package_input(
    p_name, p_price, p_active, p_services, p_equipment
  );
  v_name := v_input->>'name';
  v_price := (v_input->>'price')::numeric;
  v_active := (v_input->>'active')::boolean;
  v_services := v_input->'services';
  v_equipment := v_input->'equipment';

  if exists (
    select 1
      from public.service_packages sp
     where lower(sp.name) = lower(v_name)
       and sp.id <> p_package_id
  ) then
    raise exception 'A service package with that name already exists.';
  end if;

  select coalesce(array_agg(t.equipment_id order by t.equipment_id), '{}'::uuid[])
    into v_equipment_ids
    from (
      select distinct (x->>'equipment_id')::uuid as equipment_id
        from jsonb_array_elements(v_equipment) x
    ) t;
  v_expected := coalesce(array_length(v_equipment_ids, 1), 0);

  perform e.id
    from public.equipment e
   where e.id = any(v_equipment_ids)
     and not e.archived
   order by e.id
   for share;
  get diagnostics v_locked = row_count;
  if v_locked <> v_expected then
    raise exception 'Equipment not found or archived.';
  end if;

  begin
    update public.service_packages
       set name = v_name,
           price = v_price,
           active = v_active
     where id = p_package_id
     returning * into v_package;
  exception
    when unique_violation then
      raise exception 'A service package with that name already exists.';
  end;

  delete from public.service_package_services
   where package_id = p_package_id;
  delete from public.service_package_equipment
   where package_id = p_package_id;

  insert into public.service_package_services (
    package_id, title, description, sort_order
  )
  select
    p_package_id,
    s->>'title',
    s->>'description',
    (t.ord - 1)::integer
  from jsonb_array_elements(v_services) with ordinality as t(s, ord);

  insert into public.service_package_equipment (
    package_id, equipment_id, quantity, sort_order
  )
  select
    p_package_id,
    (x->>'equipment_id')::uuid,
    (x->>'quantity')::integer,
    (t.ord - 1)::integer
  from jsonb_array_elements(v_equipment) with ordinality as t(x, ord);

  return to_jsonb(v_package);
end;
$$;

comment on function public.update_service_package(uuid, text, numeric, boolean, jsonb, jsonb) is
  'Atomically update a service package and replace its ordered included services and equipment requirements; rejects archived equipment and duplicate names.';

revoke execute on function public.update_service_package(uuid, text, numeric, boolean, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.update_service_package(uuid, text, numeric, boolean, jsonb, jsonb)
  to service_role;

create function public.set_service_package_active(
  p_package_id uuid,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_package public.service_packages;
begin
  if p_package_id is null then
    raise exception 'Service package is required.';
  end if;
  if p_active is null then
    raise exception 'Active state is required.';
  end if;

  select * into v_package
    from public.service_packages
   where id = p_package_id
   for update;
  if not found then
    raise exception 'Service package not found.';
  end if;

  if p_active then
    perform e.id
      from public.equipment e
      join public.service_package_equipment spe
        on spe.equipment_id = e.id
     where spe.package_id = p_package_id
     order by e.id
     for share of e;

    if exists (
      select 1
        from public.service_package_equipment spe
        join public.equipment e on e.id = spe.equipment_id
       where spe.package_id = p_package_id
         and e.archived
    ) then
      raise exception 'Included equipment is archived. Replace or remove it before activating this package.';
    end if;
  end if;

  update public.service_packages
     set active = p_active
   where id = p_package_id
   returning * into v_package;

  return to_jsonb(v_package);
end;
$$;

comment on function public.set_service_package_active(uuid, boolean) is
  'Activate or deactivate a service package; activation fails while any included equipment model is archived.';

revoke execute on function public.set_service_package_active(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.set_service_package_active(uuid, boolean)
  to service_role;

-- Row Level Security and privileges ------------------------------------------

alter table public.service_packages enable row level security;
alter table public.service_package_services enable row level security;
alter table public.service_package_equipment enable row level security;

create policy service_packages_select_active
  on public.service_packages
  for select
  to authenticated
  using (active);

create policy service_packages_select_admin
  on public.service_packages
  for select
  to authenticated
  using ((select public.is_admin()));

create policy service_package_services_select_active
  on public.service_package_services
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.service_packages sp
       where sp.id = service_package_services.package_id
         and sp.active
    )
  );

create policy service_package_services_select_admin
  on public.service_package_services
  for select
  to authenticated
  using ((select public.is_admin()));

create policy service_package_equipment_select_active
  on public.service_package_equipment
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.service_packages sp
       where sp.id = service_package_equipment.package_id
         and sp.active
    )
  );

create policy service_package_equipment_select_admin
  on public.service_package_equipment
  for select
  to authenticated
  using ((select public.is_admin()));

revoke all on public.service_packages from public, anon, authenticated;
revoke all on public.service_package_services from public, anon, authenticated;
revoke all on public.service_package_equipment from public, anon, authenticated;

grant select on public.service_packages to authenticated;
grant select on public.service_package_services to authenticated;
grant select on public.service_package_equipment to authenticated;

grant all on public.service_packages to service_role;
grant all on public.service_package_services to service_role;
grant all on public.service_package_equipment to service_role;
