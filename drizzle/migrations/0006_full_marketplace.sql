-- BaRbaR 0006: payment method and finish-by on bookings, human-readable codes,
-- nearby search, staff details, reviews and tips through checked functions,
-- media buckets, salon visit/search analytics, approval requests, daily reports
-- and audit logging. No home-service features.

-- ---------------------------------------------------------------- columns
alter table public.salons
  add column if not exists latitude numeric(9,6) check (latitude is null or latitude between -90 and 90),
  add column if not exists longitude numeric(9,6) check (longitude is null or longitude between -180 and 180),
  add column if not exists logo_url text check (logo_url is null or char_length(logo_url) <= 500),
  add column if not exists country text not null default 'India' check (char_length(country) between 2 and 60),
  add column if not exists state text check (state is null or char_length(state) <= 60);

alter table public.staff
  add column if not exists staff_code text unique,
  add column if not exists phone text check (phone is null or char_length(phone) <= 20),
  add column if not exists portfolio_urls text[] not null default '{}' check (cardinality(portfolio_urls) <= 20);

alter table public.bookings
  add column if not exists booking_code text unique,
  add column if not exists payment_method public.payment_method not null default 'pay_at_salon',
  add column if not exists finish_by time;

-- ---------------------------------------------------------------- codes
create sequence if not exists public.staff_code_seq;
create sequence if not exists public.booking_code_seq;

create or replace function public.assign_codes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'staff' and new.staff_code is null then
    new.staff_code := 'EMP-' || lpad(nextval('public.staff_code_seq')::text, 4, '0');
  elsif tg_table_name = 'bookings' and new.booking_code is null then
    new.booking_code := 'BRB-' || lpad(nextval('public.booking_code_seq')::text, 6, '0');
  end if;
  return new;
end $$;
revoke execute on function public.assign_codes() from public, anon, authenticated;

drop trigger if exists staff_assign_code on public.staff;
create trigger staff_assign_code before insert on public.staff for each row execute function public.assign_codes();
drop trigger if exists bookings_assign_code on public.bookings;
create trigger bookings_assign_code before insert on public.bookings for each row execute function public.assign_codes();

update public.staff set staff_code = 'EMP-' || lpad(nextval('public.staff_code_seq')::text, 4, '0')
where staff_code is null;
update public.bookings set booking_code = 'BRB-' || lpad(nextval('public.booking_code_seq')::text, 6, '0')
where booking_code is null;

-- Staff codes are fixed once given.
create or replace function public.staff_code_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.staff_code is distinct from old.staff_code then new.staff_code := old.staff_code; end if;
  return new;
end $$;
drop trigger if exists staff_code_guard on public.staff;
create trigger staff_code_guard before update on public.staff for each row execute function public.staff_code_guard();

-- ---------------------------------------------------------------- salons_guard
-- Trusted database functions (reviews) may update rating fields by setting barbar.system.
create or replace function public.salons_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin')
     and coalesce(current_setting('barbar.system', true), '') <> 'on' then
    if new.status is distinct from old.status
      or new.owner_id is distinct from old.owner_id
      or new.is_demo is distinct from old.is_demo
      or new.rating is distinct from old.rating
      or new.review_count is distinct from old.review_count
      or new.slug is distinct from old.slug then
      raise exception 'Only an admin can change status, owner, slug, rating or demo flag';
    end if;
  end if;
  new.updated_at = now();
  return new;
end $$;
revoke execute on function public.salons_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------- staff_services
create or replace function public.staff_services_same_salon()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.staff st join public.services sv on sv.salon_id = st.salon_id
    where st.id = new.staff_id and sv.id = new.service_id
  ) then
    raise exception 'Staff and service must belong to the same salon';
  end if;
  return new;
end $$;
drop trigger if exists staff_services_same_salon on public.staff_services;
create trigger staff_services_same_salon before insert or update on public.staff_services
  for each row execute function public.staff_services_same_salon();

create policy staff_services_public_read on public.staff_services for select to anon, authenticated
  using (exists (select 1 from public.staff st where st.id = staff_id and public.salon_visible(st.salon_id)));

-- ---------------------------------------------------------------- create_booking
drop function if exists public.create_booking(uuid, uuid, uuid, timestamptz, text);
create or replace function public.create_booking(
  _salon_id uuid, _service_id uuid, _staff_id uuid, _start_at timestamptz,
  _notes text default null,
  _payment_method public.payment_method default 'pay_at_salon',
  _finish_by time default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r record; new_id uuid;
begin
  if uid is null then raise exception 'Please sign in to book'; end if;
  if _notes is not null and char_length(_notes) > 500 then raise exception 'Notes are too long'; end if;
  if _payment_method = 'online' then
    raise exception 'Online payment is not available yet. Please choose UPI, cash or pay at salon';
  end if;
  if (select count(*) from public.bookings where customer_id = uid and status in ('pending','confirmed') and start_at > now()) >= 5 then
    raise exception 'You can hold up to 5 upcoming bookings at a time';
  end if;
  select * into r from public._resolve_booking_slot(_salon_id, _service_id, _staff_id, _start_at, null);
  if _finish_by is not null and _finish_by < (r.end_at at time zone 'Asia/Kolkata')::time then
    raise exception 'This service ends after your finish-by time. Please pick an earlier slot';
  end if;
  if exists (
    select 1 from public.bookings b where b.customer_id = uid and b.status in ('pending','confirmed')
      and tstzrange(b.start_at, b.end_at, '[)') && tstzrange(_start_at, r.end_at, '[)')
  ) then raise exception 'You already have another booking at that time'; end if;
  begin
    insert into public.bookings (customer_id, salon_id, service_id, staff_id, start_at, end_at, status,
      price_paise, service_name, duration_min, notes, payment_method, finish_by)
    values (uid, _salon_id, _service_id, r.staff_id, _start_at, r.end_at, 'pending',
      r.price_paise, r.service_name, r.duration_min, nullif(trim(_notes), ''), _payment_method, _finish_by)
    returning id into new_id;
  exception when exclusion_violation then
    raise exception 'That time was just booked. Please pick another slot';
  end;
  insert into public.payments (booking_id, customer_id, salon_id, method, status, amount_paise)
  values (new_id, uid, _salon_id, _payment_method, 'pending', r.price_paise);
  return new_id;
end $$;
revoke execute on function public.create_booking(uuid, uuid, uuid, timestamptz, text, public.payment_method, time) from public, anon;
grant execute on function public.create_booking(uuid, uuid, uuid, timestamptz, text, public.payment_method, time) to authenticated;

-- Owners mark the salon's payment as received when they complete a booking.
create or replace function public.mark_payment_received(_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b record;
begin
  select * into b from public.bookings where id = _booking_id;
  if not found or not (public.owns_salon(b.salon_id) or public.has_role(auth.uid(), 'admin')) then
    raise exception 'Booking not found';
  end if;
  insert into public.payments (booking_id, customer_id, salon_id, method, status, amount_paise, paid_at)
  values (b.id, b.customer_id, b.salon_id, b.payment_method, 'paid', b.price_paise, now())
  on conflict (booking_id) do update set status = 'paid', paid_at = now(), updated_at = now();
end $$;
revoke execute on function public.mark_payment_received(uuid) from public, anon;
grant execute on function public.mark_payment_received(uuid) to authenticated;

-- ---------------------------------------------------------------- nearby search
create or replace function public.nearby_salons(_lat numeric, _lng numeric, _radius_km numeric default 15)
returns table (salon_id uuid, distance_km numeric)
language sql stable security definer set search_path = public as $$
  select s.id,
    round((6371 * acos(least(1, greatest(-1,
      cos(radians(_lat)) * cos(radians(s.latitude)) * cos(radians(s.longitude) - radians(_lng))
      + sin(radians(_lat)) * sin(radians(s.latitude))))))::numeric, 1) as distance_km
  from public.salons s
  where s.status = 'active' and not s.is_demo and s.latitude is not null and s.longitude is not null
    and _lat between -90 and 90 and _lng between -180 and 180
  order by 2
  limit 100
$$;
create or replace function public.nearby_salons_within(_lat numeric, _lng numeric, _radius_km numeric default 15)
returns table (salon_id uuid, distance_km numeric)
language sql stable security definer set search_path = public as $$
  select n.salon_id, n.distance_km from public.nearby_salons(_lat, _lng, _radius_km) n
  where n.distance_km <= least(greatest(_radius_km, 1), 100)
$$;
grant execute on function public.nearby_salons(numeric, numeric, numeric) to anon, authenticated;
grant execute on function public.nearby_salons_within(numeric, numeric, numeric) to anon, authenticated;

-- ---------------------------------------------------------------- reviews and tips
drop policy if exists reviews_customer_insert_completed_booking on public.reviews;
drop policy if exists tips_customer_insert_completed_booking on public.tips;

create or replace function public.refresh_salon_rating(_salon_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('barbar.system', 'on', true);
  update public.salons s set
    rating = sub.avg_rating,
    review_count = sub.n
  from (
    select round(avg(case when rating_scale = 'ten' then rating / 2.0 else rating end)::numeric, 1) as avg_rating,
           count(*)::int as n
    from public.reviews where salon_id = _salon_id and is_published
  ) sub
  where s.id = _salon_id;
  perform set_config('barbar.system', 'off', true);
end $$;
revoke execute on function public.refresh_salon_rating(uuid) from public, anon, authenticated;

create or replace function public.create_review(
  _booking_id uuid, _rating integer, _scale public.review_rating_scale default 'five',
  _text text default null, _photo_urls text[] default '{}', _video_url text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b record; new_id uuid;
begin
  if uid is null then raise exception 'Please sign in'; end if;
  select * into b from public.bookings where id = _booking_id;
  if not found or b.customer_id <> uid then raise exception 'Booking not found'; end if;
  if b.status <> 'completed' then raise exception 'You can review once your service is completed'; end if;
  if exists (select 1 from public.reviews where booking_id = _booking_id) then
    raise exception 'You have already reviewed this booking';
  end if;
  if coalesce(cardinality(_photo_urls), 0) > 5 then raise exception 'Up to 5 photos'; end if;
  insert into public.reviews (booking_id, customer_id, salon_id, staff_id, rating_scale, rating, body,
    photo_urls, video_urls, is_published)
  values (b.id, uid, b.salon_id, b.staff_id, _scale, _rating, nullif(trim(_text), ''),
    coalesce(_photo_urls, '{}'), case when nullif(trim(_video_url), '') is null then '{}' else array[trim(_video_url)] end,
    true)
  returning id into new_id;
  perform public.refresh_salon_rating(b.salon_id);
  return new_id;
end $$;
revoke execute on function public.create_review(uuid, integer, public.review_rating_scale, text, text[], text) from public, anon;
grant execute on function public.create_review(uuid, integer, public.review_rating_scale, text, text[], text) to authenticated;

create or replace function public.add_tip(_booking_id uuid, _amount_paise integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b record; new_id uuid;
begin
  if uid is null then raise exception 'Please sign in'; end if;
  if _amount_paise is null or _amount_paise < 1000 or _amount_paise > 500000 then
    raise exception 'Tip must be between ₹10 and ₹5,000';
  end if;
  select * into b from public.bookings where id = _booking_id;
  if not found or b.customer_id <> uid then raise exception 'Booking not found'; end if;
  if b.status <> 'completed' then raise exception 'You can tip once your service is completed'; end if;
  insert into public.tips (booking_id, customer_id, salon_id, staff_id, amount_paise)
  values (b.id, uid, b.salon_id, b.staff_id, _amount_paise)
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.add_tip(uuid, integer) from public, anon;
grant execute on function public.add_tip(uuid, integer) to authenticated;

-- Owners confirm a tip was received at the salon.
create or replace function public.mark_tip_received(_tip_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from public.tips where id = _tip_id;
  if not found or not (public.owns_salon(t.salon_id) or public.has_role(auth.uid(), 'admin')) then
    raise exception 'Tip not found';
  end if;
  update public.tips set payment_status = 'paid', paid_at = now() where id = _tip_id;
end $$;
revoke execute on function public.mark_tip_received(uuid) from public, anon;
grant execute on function public.mark_tip_received(uuid) to authenticated;

-- Admins can hide or republish a review.
create or replace function public.admin_set_review_published(_review_id uuid, _published boolean)
returns void language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Not authorised'; end if;
  update public.reviews set is_published = _published where id = _review_id returning salon_id into sid;
  if sid is not null then perform public.refresh_salon_rating(sid); end if;
end $$;
revoke execute on function public.admin_set_review_published(uuid, boolean) from public, anon;
grant execute on function public.admin_set_review_published(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('review-media', 'review-media', true, 52428800,
    array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm']),
  ('staff-portfolio', 'staff-portfolio', true, 10485760,
    array['image/jpeg','image/png','image/webp']),
  ('salon-media', 'salon-media', true, 10485760,
    array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "Public read BaRbaR media" on storage.objects for select to anon, authenticated
  using (bucket_id in ('review-media', 'staff-portfolio', 'salon-media'));
-- review-media/<user id>/...
create policy "Customers upload own review media" on storage.objects for insert to authenticated
  with check (bucket_id = 'review-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Customers delete own review media" on storage.objects for delete to authenticated
  using (bucket_id = 'review-media' and (storage.foldername(name))[1] = auth.uid()::text);
-- staff-portfolio/<salon id>/... and salon-media/<salon id>/...
create policy "Owners upload salon media" on storage.objects for insert to authenticated
  with check (bucket_id in ('staff-portfolio', 'salon-media')
    and public.owns_salon(((storage.foldername(name))[1])::uuid));
create policy "Owners delete salon media" on storage.objects for delete to authenticated
  using (bucket_id in ('staff-portfolio', 'salon-media')
    and public.owns_salon(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------- analytics
create table if not exists public.salon_events (
  id bigint generated always as identity primary key,
  salon_id uuid references public.salons(id) on delete cascade,
  event text not null check (event in ('view', 'search', 'booking_started')),
  service_category text check (service_category is null or char_length(service_category) <= 40),
  city text check (city is null or char_length(city) <= 60),
  created_at timestamptz not null default now()
);
create index if not exists salon_events_salon_idx on public.salon_events(salon_id, created_at);
create index if not exists salon_events_created_idx on public.salon_events(created_at);
alter table public.salon_events enable row level security;
create policy salon_events_admin_read on public.salon_events for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
create policy salon_events_owner_read on public.salon_events for select to authenticated
  using (salon_id is not null and public.owns_salon(salon_id));

-- Anyone may record an anonymous event; no personal data is stored.
create or replace function public.track_salon_event(
  _event text, _salon_id uuid default null, _service_category text default null, _city text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if _event not in ('view', 'search', 'booking_started') then return; end if;
  if _salon_id is not null and not exists (select 1 from public.salons where id = _salon_id and status = 'active') then
    return;
  end if;
  insert into public.salon_events (salon_id, event, service_category, city)
  values (_salon_id, _event, left(nullif(trim(_service_category), ''), 40), left(nullif(trim(_city), ''), 60));
end $$;
grant execute on function public.track_salon_event(text, uuid, text, text) to anon, authenticated;

-- Logins: count sign-ins per day from auth sessions, for admins.
create or replace function public.admin_activity(_from date, _to date)
returns table (day date, registrations bigint, logins bigint, salon_views bigint, searches bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Not authorised'; end if;
  return query
  select d::date,
    (select count(*) from public.profiles p where (p.created_at at time zone 'Asia/Kolkata')::date = d::date),
    (select count(*) from auth.sessions s where (s.created_at at time zone 'Asia/Kolkata')::date = d::date),
    (select count(*) from public.salon_events e where e.event = 'view' and (e.created_at at time zone 'Asia/Kolkata')::date = d::date),
    (select count(*) from public.salon_events e where e.event = 'search' and (e.created_at at time zone 'Asia/Kolkata')::date = d::date)
  from generate_series(_from, least(_to, _from + 366), interval '1 day') d
  order by 1;
end $$;
revoke execute on function public.admin_activity(date, date) from public, anon;
grant execute on function public.admin_activity(date, date) to authenticated;

-- ---------------------------------------------------------------- approvals
-- A salon registration creates an approval request automatically.
create or replace function public.salon_approval_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.is_demo and new.owner_id is not null then
    insert into public.admin_approval_requests (salon_id, owner_id) values (new.id, new.owner_id);
  end if;
  return new;
end $$;
revoke execute on function public.salon_approval_request() from public, anon, authenticated;
drop trigger if exists salon_approval_request on public.salons;
create trigger salon_approval_request after insert on public.salons
  for each row execute function public.salon_approval_request();

create or replace function public.admin_review_salon(_salon_id uuid, _approve boolean, _notes text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if not public.has_role(uid, 'admin') then raise exception 'Not authorised'; end if;
  update public.salons set status = case when _approve then 'active'::public.salon_status else 'suspended'::public.salon_status end
  where id = _salon_id;
  if not found then raise exception 'Salon not found'; end if;
  update public.admin_approval_requests set decision = case when _approve then 'approved' else 'rejected' end,
    reviewed_at = now(), reviewed_by = uid, reviewer_notes = left(nullif(trim(_notes), ''), 1000)
  where salon_id = _salon_id and decision = 'pending';
end $$;
revoke execute on function public.admin_review_salon(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_salon(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- daily reports
create or replace function public.generate_daily_report(_day date default ((now() at time zone 'Asia/Kolkata')::date - 1))
returns void language plpgsql security definer set search_path = public as $$
declare d_start timestamptz := (_day::timestamp at time zone 'Asia/Kolkata');
        d_end timestamptz := ((_day + 1)::timestamp at time zone 'Asia/Kolkata');
begin
  insert into public.daily_reports (report_date, total_customers, total_logins, total_salon_visits, total_bookings,
    completed_services, revenue_paise, most_visited_salon_id, highest_booking_salon_id, popular_service_id, details)
  select _day,
    (select count(*) from public.profiles),
    (select count(*) from auth.sessions where created_at >= d_start and created_at < d_end),
    (select count(*) from public.salon_events where event = 'view' and created_at >= d_start and created_at < d_end),
    (select count(*) from public.bookings where created_at >= d_start and created_at < d_end),
    (select count(*) from public.bookings where status = 'completed' and start_at >= d_start and start_at < d_end),
    (select coalesce(sum(price_paise), 0) from public.bookings where status = 'completed' and start_at >= d_start and start_at < d_end),
    (select salon_id from public.salon_events where event = 'view' and salon_id is not null and created_at >= d_start and created_at < d_end
       group by salon_id order by count(*) desc limit 1),
    (select salon_id from public.bookings where created_at >= d_start and created_at < d_end
       group by salon_id order by count(*) desc limit 1),
    (select service_id from public.bookings where created_at >= d_start and created_at < d_end
       group by service_id order by count(*) desc limit 1),
    jsonb_build_object(
      'new_customers', (select count(*) from public.profiles where created_at >= d_start and created_at < d_end),
      'searches', (select count(*) from public.salon_events where event = 'search' and created_at >= d_start and created_at < d_end),
      'cancelled', (select count(*) from public.bookings where status = 'cancelled' and start_at >= d_start and start_at < d_end),
      'tips_paise', (select coalesce(sum(amount_paise), 0) from public.tips where created_at >= d_start and created_at < d_end),
      'staff', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select st.staff_code, st.name, s.name as salon, count(*) as completed, sum(b.price_paise) as revenue_paise
          from public.bookings b join public.staff st on st.id = b.staff_id join public.salons s on s.id = b.salon_id
          where b.status = 'completed' and b.start_at >= d_start and b.start_at < d_end
          group by st.staff_code, st.name, s.name order by 5 desc limit 50) x)
    )
  on conflict (report_date) do update set
    total_customers = excluded.total_customers, total_logins = excluded.total_logins,
    total_salon_visits = excluded.total_salon_visits, total_bookings = excluded.total_bookings,
    completed_services = excluded.completed_services, revenue_paise = excluded.revenue_paise,
    most_visited_salon_id = excluded.most_visited_salon_id, highest_booking_salon_id = excluded.highest_booking_salon_id,
    popular_service_id = excluded.popular_service_id, details = excluded.details, generated_at = now();
end $$;
revoke execute on function public.generate_daily_report(date) from public, anon, authenticated;

create or replace function public.admin_generate_daily_report(_day date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Not authorised'; end if;
  perform public.generate_daily_report(_day);
end $$;
revoke execute on function public.admin_generate_daily_report(date) from public, anon;
grant execute on function public.admin_generate_daily_report(date) to authenticated;

create extension if not exists pg_cron;
-- 00:15 India time = 18:45 UTC
select cron.schedule('barbar-daily-report', '45 18 * * *', $$select public.generate_daily_report()$$);

-- ---------------------------------------------------------------- audit log
create or replace function public.audit_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare rec jsonb; old_rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  old_rec := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  if tg_op = 'UPDATE' and tg_table_name = 'bookings' and old_rec->>'status' = rec->>'status' then
    return new;
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), lower(tg_op), tg_table_name, rec->>'id',
    case when tg_table_name = 'bookings'
      then jsonb_build_object('from', old_rec->>'status', 'to', rec->>'status')
      when tg_op = 'UPDATE'
      then (select coalesce(jsonb_object_agg(k, jsonb_build_object('from', old_rec->k, 'to', rec->k)), '{}'::jsonb)
            from jsonb_object_keys(rec) k where k not in ('updated_at') and rec->k is distinct from old_rec->k)
      else '{}'::jsonb end);
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function public.audit_change() from public, anon, authenticated;

drop trigger if exists audit_salons on public.salons;
create trigger audit_salons after insert or update or delete on public.salons for each row execute function public.audit_change();
drop trigger if exists audit_services on public.services;
create trigger audit_services after insert or update or delete on public.services for each row execute function public.audit_change();
drop trigger if exists audit_offers on public.offers;
create trigger audit_offers after insert or update or delete on public.offers for each row execute function public.audit_change();
drop trigger if exists audit_bookings on public.bookings;
create trigger audit_bookings after update on public.bookings for each row execute function public.audit_change();
drop trigger if exists audit_user_roles on public.user_roles;
create trigger audit_user_roles after insert or delete on public.user_roles for each row execute function public.audit_change();

-- ---------------------------------------------------------------- offers touch
drop trigger if exists offers_touch on public.offers;
create trigger offers_touch before update on public.offers for each row execute function public.touch_updated_at();
