-- BaRbaR marketplace extensions: offers, payments, reviews, tips, staff-service assignments,
-- approval evidence, operational costs, reports, and audit trail.
-- No home-service tables or workflows are introduced.

create type public.payment_method as enum ('online', 'pay_at_salon', 'cash', 'upi');
create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded');
create type public.review_rating_scale as enum ('five', 'ten');
create type public.offer_status as enum ('draft', 'active', 'expired', 'disabled');

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid references public.salons(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  description text check (description is null or char_length(description) <= 300),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (salon_id, name)
);
create index service_categories_active_idx on public.service_categories(is_active, sort_order);

create table public.staff_services (
  staff_id uuid not null references public.staff(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (staff_id, service_id)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons(id) on delete cascade,
  service_id uuid references public.services(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  description text check (description is null or char_length(description) <= 500),
  discount_percent numeric(5,2) check (discount_percent is null or discount_percent between 0 and 100),
  discount_paise integer check (discount_paise is null or discount_paise >= 0),
  promotional_price_paise integer check (promotional_price_paise is null or promotional_price_paise >= 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.offer_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (num_nonnulls(discount_percent, discount_paise, promotional_price_paise) = 1)
);
create index offers_public_active_idx on public.offers(salon_id, starts_at, ends_at) where status = 'active';

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  salon_id uuid not null references public.salons(id) on delete cascade,
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  amount_paise integer not null check (amount_paise >= 0),
  provider text check (provider is null or char_length(provider) <= 80),
  provider_reference text check (provider_reference is null or char_length(provider_reference) <= 180),
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_salon_status_idx on public.payments(salon_id, status, created_at);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  salon_id uuid not null references public.salons(id) on delete cascade,
  staff_id uuid not null references public.staff(id) on delete restrict,
  rating_scale public.review_rating_scale not null default 'five',
  rating integer not null check (rating between 1 and 10),
  body text check (body is null or char_length(body) <= 2000),
  photo_urls text[] not null default '{}',
  video_urls text[] not null default '{}',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  check ((rating_scale = 'five' and rating between 1 and 5) or (rating_scale = 'ten' and rating between 1 and 10))
);
create index reviews_salon_public_idx on public.reviews(salon_id, is_published, created_at desc);

create table public.tips (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  salon_id uuid not null references public.salons(id) on delete cascade,
  staff_id uuid not null references public.staff(id) on delete restrict,
  amount_paise integer not null check (amount_paise > 0),
  payment_status public.payment_status not null default 'pending',
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index tips_staff_paid_idx on public.tips(staff_id, payment_status, created_at);

create table public.salon_costs (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons(id) on delete cascade,
  description text not null check (char_length(description) between 2 and 160),
  amount_paise integer not null check (amount_paise >= 0),
  cost_date date not null,
  category text not null default 'operating' check (char_length(category) between 2 and 60),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index salon_costs_date_idx on public.salon_costs(salon_id, cost_date);

create table public.admin_approval_requests (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  documents jsonb not null default '[]'::jsonb check (jsonb_typeof(documents) = 'array'),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  decision text not null default 'pending' check (decision in ('pending', 'approved', 'rejected')),
  reviewer_notes text check (reviewer_notes is null or char_length(reviewer_notes) <= 1000)
);
create index approval_requests_queue_idx on public.admin_approval_requests(decision, submitted_at);

create table public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  report_date date not null unique,
  total_customers integer not null default 0 check (total_customers >= 0),
  total_logins integer not null default 0 check (total_logins >= 0),
  total_salon_visits integer not null default 0 check (total_salon_visits >= 0),
  total_bookings integer not null default 0 check (total_bookings >= 0),
  completed_services integer not null default 0 check (completed_services >= 0),
  revenue_paise bigint not null default 0 check (revenue_paise >= 0),
  most_visited_salon_id uuid references public.salons(id) on delete set null,
  highest_booking_salon_id uuid references public.salons(id) on delete set null,
  popular_service_id uuid references public.services(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (char_length(action) between 2 and 120),
  entity_type text not null check (char_length(entity_type) between 2 and 80),
  entity_id text check (entity_id is null or char_length(entity_id) <= 180),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);

-- RLS defaults closed. Policies explicitly constrain rows to the owning salon,
-- the booking customer, or a platform admin.
alter table public.service_categories enable row level security;
alter table public.staff_services enable row level security;
alter table public.offers enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.tips enable row level security;
alter table public.salon_costs enable row level security;
alter table public.admin_approval_requests enable row level security;
alter table public.daily_reports enable row level security;
alter table public.audit_logs enable row level security;

create policy service_categories_public_read on public.service_categories for select to anon, authenticated
  using (is_active and (salon_id is null or exists (select 1 from public.salons s where s.id = salon_id and s.status = 'active')));
create policy service_categories_owner_manage on public.service_categories for all to authenticated
  using (public.has_role(auth.uid(), 'salon_owner') and (salon_id is null or exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid())))
  with check (public.has_role(auth.uid(), 'salon_owner') and (salon_id is null or exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid())));
create policy service_categories_admin_manage on public.service_categories for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy staff_services_owner_manage on public.staff_services for all to authenticated
  using (exists (select 1 from public.staff st join public.salons s on s.id = st.salon_id where st.id = staff_id and s.owner_id = auth.uid() and public.has_role(auth.uid(), 'salon_owner')))
  with check (exists (select 1 from public.staff st join public.salons s on s.id = st.salon_id where st.id = staff_id and s.owner_id = auth.uid() and public.has_role(auth.uid(), 'salon_owner')));
create policy staff_services_admin_read on public.staff_services for select to authenticated using (public.has_role(auth.uid(), 'admin'));

create policy offers_public_read_active on public.offers for select to anon, authenticated
  using (status = 'active' and now() between starts_at and ends_at and exists (select 1 from public.salons s where s.id = salon_id and s.status = 'active'));
create policy offers_owner_manage on public.offers for all to authenticated
  using (public.has_role(auth.uid(), 'salon_owner') and exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()))
  with check (public.has_role(auth.uid(), 'salon_owner') and exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()));
create policy offers_admin_manage on public.offers for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy payments_customer_read on public.payments for select to authenticated using (customer_id = auth.uid());
create policy payments_owner_read on public.payments for select to authenticated using (exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()));
create policy payments_admin_manage on public.payments for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy reviews_public_read on public.reviews for select to anon, authenticated using (is_published);
create policy reviews_customer_read on public.reviews for select to authenticated using (customer_id = auth.uid());
create policy reviews_customer_insert_completed_booking on public.reviews for insert to authenticated
  with check (customer_id = auth.uid() and exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid() and b.status = 'completed'));
create policy reviews_owner_read on public.reviews for select to authenticated using (exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()));
create policy reviews_admin_manage on public.reviews for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy tips_customer_read on public.tips for select to authenticated using (customer_id = auth.uid());
create policy tips_customer_insert_completed_booking on public.tips for insert to authenticated
  with check (customer_id = auth.uid() and exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid() and b.status = 'completed'));
create policy tips_owner_read on public.tips for select to authenticated using (exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()));
create policy tips_admin_manage on public.tips for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy salon_costs_owner_manage on public.salon_costs for all to authenticated
  using (public.has_role(auth.uid(), 'salon_owner') and exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()))
  with check (public.has_role(auth.uid(), 'salon_owner') and exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()));
create policy salon_costs_admin_read on public.salon_costs for select to authenticated using (public.has_role(auth.uid(), 'admin'));

create policy approval_requests_owner_read_insert on public.admin_approval_requests for select to authenticated using (owner_id = auth.uid());
create policy approval_requests_owner_insert on public.admin_approval_requests for insert to authenticated with check (owner_id = auth.uid() and exists (select 1 from public.salons s where s.id = salon_id and s.owner_id = auth.uid()));
create policy approval_requests_admin_manage on public.admin_approval_requests for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy daily_reports_admin_read on public.daily_reports for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy audit_logs_admin_read on public.audit_logs for select to authenticated using (public.has_role(auth.uid(), 'admin'));
