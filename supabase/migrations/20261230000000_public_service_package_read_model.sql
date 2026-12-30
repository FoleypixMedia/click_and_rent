-- Public service package read model (Scrum 34).
--
-- Signed-out and signed-in visitors browse active service packages through
-- these security-definer read functions. The functions return only the
-- customer-facing package projection plus equipment model names and an
-- archived flag, so `anon` needs no direct SELECT on service packages or
-- equipment (which holds internal columns such as deprecated_value).

create function public.get_public_service_packages()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sp.id,
        'name', sp.name,
        'price', sp.price,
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
            where sps.package_id = sp.id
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
            where spe.package_id = sp.id
          ),
          '[]'::jsonb
        )
      )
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
  select jsonb_build_object(
    'id', sp.id,
    'name', sp.name,
    'price', sp.price,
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
        where sps.package_id = sp.id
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
        where spe.package_id = sp.id
      ),
      '[]'::jsonb
    )
  )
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
