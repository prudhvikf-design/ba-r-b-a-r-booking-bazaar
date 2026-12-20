-- Per-stylist working days and leave, owner reassignment, offers applied at booking,
-- editable commission, and top-rated masters.

-- ---------------------------------------------------------------- staff availability
alter table public.staff
  add column if not exists working_days smallint[] not null default '{0,1,2,3,4,5,6}'
    check (working_days <@ array[0,1,2,3,4,5,6]::smallint[]);

create table if not exists public.staff_leave (
  staff_id uuid not null references public.staff(id) on delete cascade,
  leave_date date not null,
  reason text check (reason is null or char_length(reason) <= 120),
  created_at timestamptz not null default now(),
  primary key (staff_id, leave_date)
);
alter table public.staff_leave enable row level security;
create policy staff_leave_owner_manage on public.staff_leave for all to authenticated
  using (exists (select 1 from public.staff st where st.id = staff_id and (public.owns_salon(st.salon_id) or public.has_role(auth.uid(), 'admin'))))
  with check (exists (select 1 from public.staff st where st.id = staff_id and (public.owns_salon(st.salon_id) or public.has_role(auth.uid(), 'admin'))));

create or replace function public.staff_works(_staff_id uuid, _day date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.staff st
    where st.id = _staff_id and st.is_active
      and extract(dow from _day)::smallint = any(st.working_days)
      and not exists (select 1 from public.staff_leave l where l.staff_id = st.id and l.leave_date = _day)
  )
$$;
revoke execute on function public.staff_works(uuid, date) from public, anon;
grant execute on function public.staff_works(uuid, date) to authenticated;

create or replace function public._resolve_booking_slot(
  _salon_id uuid, _service_id uuid, _staff_id uuid, _start_at timestamptz, _exclude_booking uuid
) returns table (staff_id uuid, end_at timestamptz, price_paise integer, service_name text, duration_min integer)
language plpgsql security definer set search_path = public as $$
declare svc record; hrs record; local_start timestamp; local_end timestamp; v_end timestamptz; v_staff uuid;
begin
  if not exists (select 1 from public.salons s where s.id = _salon_id and s.status = 'active' and not s.is_demo) then
    raise exception 'This salon is not accepting bookings right now';
  end if;
  select * into svc from public.services sv where sv.id = _service_id and sv.salon_id = _salon_id and sv.is_active;
  if not found then raise exception 'This service is not available at this salon'; end if;
  if _start_at < now() + interval '15 minutes' then raise exception 'Please choose a time at least 15 minutes from now'; end if;
  if _start_at > now() + interval '60 days' then raise exception 'Bookings can be made up to 60 days ahead'; end if;

  local_start := _start_at at time zone 'Asia/Kolkata';
  local_end := local_start + make_interval(mins => svc.duration_min);
  if extract(minute from local_start)::int % 15 <> 0 or extract(second from local_start) <> 0 then
    raise exception 'Please choose a valid time slot';
  end if;
  select * into hrs from public.salon_hours h where h.salon_id = _salon_id and h.weekday = extract(dow from local_start)::int;
  if not found or hrs.is_closed then raise exception 'The salon is closed on that day'; end if;
  if local_end::date <> local_start::date or local_start::time < hrs.open_time or local_end::time > hrs.close_time then
    raise exception 'That time is outside opening hours';
  end if;
  v_end := _start_at + make_interval(mins => svc.duration_min);

  if _staff_id is not null then
    if not exists (select 1 from public.staff st where st.id = _staff_id and st.salon_id = _salon_id and st.is_active) then
      raise exception 'The selected stylist is not available';
    end if;
    if not public.staff_works(_staff_id, local_start::date) then
      raise exception 'The selected stylist is off that day';
    end if;
    if exists (
      select 1 from public.bookings b
      where b.staff_id = _staff_id and b.status in ('pending','confirmed')
        and b.id is distinct from _exclude_booking
        and tstzrange(b.start_at, b.end_at, '[)') && tstzrange(_start_at, v_end, '[)')
    ) then
      raise exception 'That time was just booked. Please pick another slot';
    end if;
    v_staff := _staff_id;
  else
    select st.id into v_staff from public.staff st
    where st.salon_id = _salon_id and st.is_active
      and public.staff_works(st.id, local_start::date)
      and not exists (
        select 1 from public.bookings b
        where b.staff_id = st.id and b.status in ('pending','confirmed')
          and b.id is distinct from _exclude_booking
          and tstzrange(b.start_at, b.end_at, '[)') && tstzrange(_start_at, v_end, '[)')
      )
    order by (select count(*) from public.bookings b2 where b2.staff_id = st.id and b2.start_at::date = _start_at::date), st.created_at
    limit 1;
    if v_staff is null then raise exception 'No stylist is free at that time. Please pick another slot'; end if;
  end if;

  return query select v_staff, v_end, svc.price_paise, svc.name, svc.duration_min;
end $$;
revoke all on function public._resolve_booking_slot(uuid, uuid, uuid, timestamptz, uuid) from public, anon, authenticated;

create or replace function public.get_available_slots(_salon_id uuid, _service_id uuid, _staff_id uuid, _date date)
returns setof timestamptz language plpgsql stable security definer set search_path = public as $$
declare dur int; hrs record; t timestamp; s timestamptz; e timestamptz;
begin
  if not exists (select 1 from public.salons where id = _salon_id and status = 'active') then return; end if;
  select duration_min into dur from public.services where id = _service_id and salon_id = _salon_id and is_active;
  if dur is null then return; end if;
  select * into hrs from public.salon_hours where salon_id = _salon_id and weekday = extract(dow from _date)::int;
  if not found or hrs.is_closed then return; end if;
  t := _date + hrs.open_time;
  while t + make_interval(mins => dur) <= _date + hrs.close_time loop
    s := t at time zone 'Asia/Kolkata'; e := s + make_interval(mins => dur);
    if s >= now() + interval '15 minutes' and s <= now() + interval '60 days' then
      if exists (select 1 from public.staff st where st.salon_id = _salon_id and st.is_active
        and (_staff_id is null or st.id = _staff_id)
        and public.staff_works(st.id, _date)
        and not exists (select 1 from public.bookings b where b.staff_id = st.id and b.status in ('pending','confirmed')
          and tstzrange(b.start_at, b.end_at, '[)') && tstzrange(s, e, '[)'))) then
        return next s;
      end if;
    end if;
    t := t + interval '15 minutes';
  end loop;
end $$;
grant execute on function public.get_available_slots(uuid, uuid, uuid, date) to anon, authenticated;

-- ---------------------------------------------------------------- owner reassigns a booking
create or replace function public.owner_reassign_booking(_booking_id uuid, _staff_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b record;
begin
  select * into b from public.bookings where id = _booking_id for update;
  if not found or not (public.owns_salon(b.salon_id) or public.has_role(auth.uid(), 'admin')) then
    raise exception 'Booking not found';
  end if;
  if b.status not in ('pending', 'confirmed') then raise exception 'Only upcoming bookings can be reassigned'; end if;
  if not exists (select 1 from public.staff where id = _staff_id and salon_id = b.salon_id and is_active) then
    raise exception 'Choose an active team member of this salon';
  end if;
  if not public.staff_works(_staff_id, (b.start_at at time zone 'Asia/Kolkata')::date) then
    raise exception 'That team member is off that day';
  end if;
  begin
    update public.bookings set staff_id = _staff_id where id = b.id;
  exception when exclusion_violation then
    raise exception 'That team member already has a booking at this time';
  end;
end $$;
revoke execute on function public.owner_reassign_booking(uuid, uuid) from public, anon;
grant execute on function public.owner_reassign_booking(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- offers applied at booking
alter table public.bookings
  add column if not exists offer_id uuid references public.offers(id) on delete set null,
  add column if not exists list_price_paise integer check (list_price_paise is null or list_price_paise >= 0),
  add column if not exists discount_paise integer not null default 0 check (discount_paise >= 0);

create or replace function public.best_offer_price(_salon_id uuid, _service_id uuid, _price integer, _at timestamptz)
returns table (offer_id uuid, final_price integer)
language sql stable security definer set search_path = public as $$
  select o.id,
    greatest(0, least(_price,
      case
        when o.discount_percent is not null then round(_price * (1 - o.discount_percent / 100.0))::int
        when o.discount_paise is not null then _price - o.discount_paise
        else coalesce(o.promotional_price_paise, _price)
      end)) as final_price
  from public.offers o
  where o.salon_id = _salon_id and o.status = 'active'
    and _at between o.starts_at and o.ends_at
    and (o.service_id is null or o.service_id = _service_id)
  order by 2 asc, o.created_at
  limit 1
$$;
grant execute on function public.best_offer_price(uuid, uuid, integer, timestamptz) to anon, authenticated;

create or replace function public.create_booking(
  _salon_id uuid, _service_id uuid, _staff_id uuid, _start_at timestamptz,
  _notes text default null,
  _payment_method public.payment_method default 'pay_at_salon',
  _finish_by time default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r record; new_id uuid; o record; final_price integer;
begin
  if uid is null then raise exception 'Please sign in to book'; end if;
  if _notes is not null and char_length(_notes) > 500 then raise exception 'Notes are too long'; end if;
  if _payment_method = 'online' then
    raise exception 'Choose UPI, cash or pay at salon now; you can pay online from the booking page';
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
  select * into o from public.best_offer_price(_salon_id, _service_id, r.price_paise, now());
  final_price := coalesce(o.final_price, r.price_paise);
  begin
    insert into public.bookings (customer_id, salon_id, service_id, staff_id, start_at, end_at, status,
      price_paise, list_price_paise, discount_paise, offer_id, service_name, duration_min, notes, payment_method, finish_by)
    values (uid, _salon_id, _service_id, r.staff_id, _start_at, r.end_at, 'pending',
      final_price, r.price_paise, r.price_paise - final_price, o.offer_id, r.service_name, r.duration_min,
      nullif(trim(_notes), ''), _payment_method, _finish_by)
    returning id into new_id;
  exception when exclusion_violation then
    raise exception 'That time was just booked. Please pick another slot';
  end;
  insert into public.payments (booking_id, customer_id, salon_id, method, status, amount_paise)
  values (new_id, uid, _salon_id, _payment_method, 'pending', final_price);
  return new_id;
end $$;
revoke execute on function public.create_booking(uuid, uuid, uuid, timestamptz, text, public.payment_method, time) from public, anon;
grant execute on function public.create_booking(uuid, uuid, uuid, timestamptz, text, public.payment_method, time) to authenticated;

-- ---------------------------------------------------------------- editable commission
create table if not exists public.platform_settings (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;
create policy platform_settings_read on public.platform_settings for select to authenticated using (true);
create policy platform_settings_admin on public.platform_settings for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
insert into public.platform_settings (key, value) values ('commission_percent', '10') on conflict do nothing;
drop trigger if exists audit_platform_settings on public.platform_settings;
create or replace function public.audit_settings()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), lower(tg_op), 'platform_settings', new.key,
    jsonb_build_object('from', case when tg_op = 'UPDATE' then old.value end, 'to', new.value));
  return new;
end $$;
revoke execute on function public.audit_settings() from public, anon, authenticated;
create trigger audit_platform_settings after insert or update on public.platform_settings
  for each row execute function public.audit_settings();

-- ---------------------------------------------------------------- top-rated masters
create or replace function public.top_masters(_city text default null, _limit int default 30)
returns table (staff_id uuid, name text, title text, avatar_url text, years_experience int,
  salon_name text, salon_slug text, area text, city text, rating numeric, reviews bigint)
language sql stable security definer set search_path = public as $$
  select st.id, st.name, st.title, st.avatar_url, st.years_experience,
    s.name, s.slug, s.area, s.city,
    round(avg(case when r.rating_scale = 'ten' then r.rating / 2.0 else r.rating end)::numeric, 1),
    count(r.id)
  from public.staff st
  join public.salons s on s.id = st.salon_id and s.status = 'active' and not s.is_demo
  join public.reviews r on r.staff_id = st.id and r.is_published
  where st.is_active and (_city is null or lower(s.city) = lower(_city))
  group by st.id, s.id
  order by 10 desc, 11 desc
  limit least(greatest(_limit, 1), 100)
$$;
grant execute on function public.top_masters(text, int) to anon, authenticated;
