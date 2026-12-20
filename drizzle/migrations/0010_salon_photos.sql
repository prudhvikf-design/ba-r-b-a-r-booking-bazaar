-- Salon photo gallery uploaded by the owner (salon-media/<salon id>/...).
alter table public.salons
  add column if not exists photo_urls text[] not null default '{}' check (cardinality(photo_urls) <= 20);
