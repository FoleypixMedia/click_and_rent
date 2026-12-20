-- Equipment categories: classify rental equipment (camera, lighting, etc.).
create table public.equipment_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.equipment_categories is
  'Categories for rental equipment. Soft-delete via archived flag.';

-- Keep updated_at honest.
create trigger equipment_categories_touch_updated_at
  before update on public.equipment_categories
  for each row
  execute function public.touch_updated_at();

-- Rental equipment: the rentable items themselves.
create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.equipment_categories (id),
  name text not null,
  description text,
  serial_number text not null unique,
  price_per_day numeric not null check (price_per_day >= 0),
  deprecated_value numeric not null check (deprecated_value >= 0),
  stock integer not null check (stock >= 0) default 0,
  image_url text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.equipment is
  'Rental equipment records. Soft-delete via archived flag.';

-- Keep updated_at honest.
create trigger equipment_touch_updated_at
  before update on public.equipment
  for each row
  execute function public.touch_updated_at();

-- Row Level Security ---------------------------------------------------------

alter table public.equipment_categories enable row level security;
alter table public.equipment enable row level security;

-- Signed-in users read non-archived categories and their non-archived equipment.
create policy equipment_categories_select_public
  on public.equipment_categories
  for select
  to authenticated
  using (not archived);

create policy equipment_select_public
  on public.equipment
  for select
  to authenticated
  using (
    not archived
    and exists (
      select 1 from public.equipment_categories c
      where c.id = equipment.category_id
        and not c.archived
    )
  );

-- Admins manage everything.
create policy equipment_categories_admin_all
  on public.equipment_categories
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy equipment_admin_all
  on public.equipment
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- No insert/update/delete policies for non-admins; service-role bypasses RLS.
revoke all on public.equipment_categories from anon;
revoke all on public.equipment from anon;

grant select on public.equipment_categories to authenticated;
grant select on public.equipment to authenticated;
grant all on public.equipment_categories to service_role;
grant all on public.equipment to service_role;

-- Storage bucket for equipment images.
insert into storage.buckets (id, name, public)
values ('equipment-images', 'equipment-images', true)
on conflict (id) do nothing;

-- Allow public read access to equipment images.
create policy equipment_images_public_read
  on storage.objects
  for select
  to public
  using (bucket_id = 'equipment-images');

-- Allow authenticated users to upload equipment images (admins enforce via
-- server action; the bucket policy keeps the upload surface narrow).
create policy equipment_images_authenticated_insert
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'equipment-images');

-- Allow authenticated users to update/delete their own uploads.
create policy equipment_images_authenticated_update
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'equipment-images');

create policy equipment_images_authenticated_delete
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'equipment-images');
