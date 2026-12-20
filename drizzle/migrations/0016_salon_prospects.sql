-- Salons the admin wants to invite to BaRbaR. Admin-only; never shown to customers.
-- Holds only basic business facts the admin typed in (name, address, phone, map link),
-- no photos, ratings or reviews copied from other sites.
create table if not exists public.salon_prospects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  phone text check (phone is null or length(phone) <= 30),
  address_line text check (address_line is null or length(address_line) <= 300),
  area text check (area is null or length(area) <= 80),
  city text check (city is null or length(city) <= 80),
  maps_url text check (maps_url is null or length(maps_url) <= 500),
  source text not null default 'manual' check (source in ('manual','google_maps','openstreetmap','referral')),
  status text not null default 'new' check (status in ('new','contacted','invited','joined','declined')),
  notes text check (notes is null or length(notes) <= 1000),
  salon_id uuid references public.salons(id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists salon_prospects_name_city on public.salon_prospects (lower(name), lower(coalesce(city,'')));
alter table public.salon_prospects enable row level security;
drop policy if exists "admins manage prospects" on public.salon_prospects;
create policy "admins manage prospects" on public.salon_prospects
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create or replace function public.touch_salon_prospect() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists salon_prospects_touch on public.salon_prospects;
create trigger salon_prospects_touch before update on public.salon_prospects
  for each row execute function public.touch_salon_prospect();
