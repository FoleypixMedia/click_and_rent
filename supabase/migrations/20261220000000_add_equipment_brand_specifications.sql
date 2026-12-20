-- SCRUM-26 equipment detail page: brand + specifications on each model, and a
-- customer-safe aggregate unit count for the availability status.

alter table public.equipment
  add column brand text,
  add column specifications jsonb;

comment on column public.equipment.brand is
  'Manufacturer/brand shown on the equipment detail page (e.g. Benro).';

comment on column public.equipment.specifications is
  'Ordered list of { label, value } specification pairs shown on the detail page Specifications tab.';

alter table public.equipment
  add constraint equipment_brand_length_check
    check (brand is null or char_length(brand) <= 100),
  add constraint equipment_specifications_array_check
    check (specifications is null or jsonb_typeof(specifications) = 'array');

-- Unit rows are admin-only (they expose serial numbers), but the detail page
-- needs available/total counts for customers. Expose counts only.
create function public.equipment_unit_counts(p_equipment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'available', count(*) filter (where u.status = 'available'),
    'total', count(*)
  )
  from public.equipment_units u
  where u.equipment_id = p_equipment_id;
$$;

comment on function public.equipment_unit_counts(uuid) is
  'Aggregate available/total unit counts for an equipment model; exposes counts only, never serial numbers.';

revoke execute on function public.equipment_unit_counts(uuid)
  from public, anon;
grant execute on function public.equipment_unit_counts(uuid)
  to authenticated, service_role;
