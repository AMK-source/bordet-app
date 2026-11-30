-- Preserve image credit and reuse-license details for restaurant photos.
alter table public.restaurants
  add column if not exists image_attribution text,
  add column if not exists image_license text,
  add column if not exists image_license_url text,
  add column if not exists image_source_url text;
