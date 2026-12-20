-- Fix: one shared trigger read new.staff_code on bookings rows, which made every booking
-- insert fail. Use one function per table.
create or replace function public.assign_staff_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.staff_code is null then
    new.staff_code := 'EMP-' || lpad(nextval('public.staff_code_seq')::text, 4, '0');
  end if;
  return new;
end $$;
create or replace function public.assign_booking_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.booking_code is null then
    new.booking_code := 'BRB-' || lpad(nextval('public.booking_code_seq')::text, 6, '0');
  end if;
  return new;
end $$;
revoke execute on function public.assign_staff_code() from public, anon, authenticated;
revoke execute on function public.assign_booking_code() from public, anon, authenticated;
drop trigger if exists staff_assign_code on public.staff;
create trigger staff_assign_code before insert on public.staff for each row execute function public.assign_staff_code();
drop trigger if exists bookings_assign_code on public.bookings;
create trigger bookings_assign_code before insert on public.bookings for each row execute function public.assign_booking_code();
drop function if exists public.assign_codes();
