-- In-app notifications and UPI payments straight to the salon.

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text check (body is null or char_length(body) <= 500),
  link text check (link is null or (link like '/%' and char_length(link) <= 200)),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
create policy notifications_own_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_own_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, update (read_at) on public.notifications to authenticated;

create or replace function public.notify(_user uuid, _title text, _body text, _link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, link)
  select _user, left(_title, 120), left(_body, 500), _link
  where _user is not null and exists (select 1 from public.profiles where id = _user);
$$;
revoke execute on function public.notify(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.notify_booking_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare s record; who text; when_txt text;
begin
  select id, name, owner_id into s from public.salons where id = new.salon_id;
  when_txt := to_char(new.start_at at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM');
  if tg_op = 'INSERT' then
    select coalesce(nullif(full_name, ''), 'A customer') into who from public.profiles where id = new.customer_id;
    perform public.notify(s.owner_id, 'New booking ' || coalesce(new.booking_code, ''),
      who || ' booked ' || new.service_name || ' on ' || when_txt || '. Please confirm.', '/owner');
  elsif new.status is distinct from old.status then
    if new.status in ('confirmed', 'completed', 'no_show') or (new.status = 'cancelled' and new.cancelled_by is distinct from new.customer_id) then
      perform public.notify(new.customer_id,
        case new.status when 'confirmed' then 'Booking confirmed'
          when 'completed' then 'Thanks for visiting ' || s.name
          when 'no_show' then 'Marked as missed'
          else 'Booking cancelled by the salon' end,
        new.service_name || ' at ' || s.name || ' on ' || when_txt ||
          case when new.status = 'completed' then '. Leave a review or a tip?' else '.' end,
        '/bookings/' || new.id);
    elsif new.status = 'cancelled' then
      perform public.notify(s.owner_id, 'Booking cancelled ' || coalesce(new.booking_code, ''),
        'The customer cancelled ' || new.service_name || ' on ' || when_txt || '.', '/owner');
    end if;
  elsif new.start_at is distinct from old.start_at then
    perform public.notify(s.owner_id, 'Booking rescheduled ' || coalesce(new.booking_code, ''),
      new.service_name || ' moved to ' || when_txt || '. Please confirm.', '/owner');
  end if;
  return new;
end $$;
revoke execute on function public.notify_booking_change() from public, anon, authenticated;
drop trigger if exists notify_booking_change on public.bookings;
create trigger notify_booking_change after insert or update on public.bookings
  for each row execute function public.notify_booking_change();

create or replace function public.notify_salon_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    perform public.notify(new.owner_id,
      case new.status when 'active' then new.name || ' is approved and live'
        when 'suspended' then new.name || ' is not authorised'
        else new.name || ' is waiting for approval' end,
      case new.status when 'active' then 'Customers can now find and book your salon.'
        else 'Open your dashboard for details and the admin''s note.' end,
      '/owner');
  end if;
  return new;
end $$;
revoke execute on function public.notify_salon_status() from public, anon, authenticated;
drop trigger if exists notify_salon_status on public.salons;
create trigger notify_salon_status after update on public.salons
  for each row execute function public.notify_salon_status();

create or replace function public.notify_new_salon()
returns trigger language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if not new.is_demo then
    for a in select user_id from public.user_roles where role = 'admin' loop
      perform public.notify(a.user_id, 'New salon to approve', new.name || ', ' || new.area || ', ' || new.city, '/admin');
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.notify_new_salon() from public, anon, authenticated;
drop trigger if exists notify_new_salon on public.salons;
create trigger notify_new_salon after insert on public.salons
  for each row execute function public.notify_new_salon();

-- UPI: the salon's UPI ID; customers pay from their UPI app; the owner confirms receipt.
alter table public.salons
  add column if not exists upi_id text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$');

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
  perform public.notify(b.customer_id, 'Payment received',
    b.service_name || ': ' || to_char(b.price_paise / 100.0, 'FM999999990.00') || ' rupees received. Thank you!',
    '/bookings/' || b.id);
end $$;
