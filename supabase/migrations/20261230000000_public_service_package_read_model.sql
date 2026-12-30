-- Public service package read model (Scrum 34).
--
-- Signed-out and signed-in visitors browse active service packages through
-- these security-definer read functions. The functions return only the
-- customer-facing package projection plus equipment model names and an
-- archived flag, so `anon` needs no direct SELECT on service packages or
-- equipment (which holds internal columns such as deprecated_value).

-- Shared customer-facing projection for one package row ------------------------

-- Used by both public read RPCs. Not callable over the API.
create function public.service_package_public_json(
  p_package public.service_packages
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_package.id,
    'name', p_package.name,
    'price', p_package.price,
    'services', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', sps.id,
            'title', sps.title,
            'description', sps.description
          )
          order by sps.sort_order
        )
        from public.service_package_services as sps
        where sps.package_id = p_package.id
      ),
      '[]'::jsonb
    ),
    'equipment', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'equipment_id', spe.equipment_id,
            'name', e.name,
            'quantity', spe.quantity,
            'archived', e.archived
          )
          order by spe.sort_order
        )
        from public.service_package_equipment as spe
        join public.equipment as e
          on e.id = spe.equipment_id
        where spe.package_id = p_package.id
      ),
      '[]'::jsonb
    )
  );
$$;

comment on function public.service_package_public_json(public.service_packages) is
  'Internal public projection for one service package: header, ordered services, and equipment requirements with archived flag.';

revoke all on function public.service_package_public_json(public.service_packages)
  from public, anon, authenticated, service_role;

-- Public read RPCs -------------------------------------------------------------

create function public.get_public_service_packages()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      public.service_package_public_json(sp)
      order by lower(sp.name), sp.id
    ),
    '[]'::jsonb
  )
  from public.service_packages as sp
  where sp.active;
$$;

comment on function public.get_public_service_packages() is
  'Public read model: active service packages with ordered included services and equipment requirements (including archived model names).';

revoke all on function public.get_public_service_packages()
  from public, anon, authenticated, service_role;
grant execute on function public.get_public_service_packages()
  to anon, authenticated, service_role;

create function public.get_public_service_package(p_package_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.service_package_public_json(sp)
  from public.service_packages as sp
  where sp.id = p_package_id
    and sp.active;
$$;

comment on function public.get_public_service_package(uuid) is
  'Public read model: one active service package with ordered included services and equipment requirements; null when inactive or unknown.';

revoke all on function public.get_public_service_package(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_public_service_package(uuid)
  to anon, authenticated, service_role;
