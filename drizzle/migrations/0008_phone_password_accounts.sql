-- Accounts register with name, mobile number and password. The app signs them up with a
-- private login address <digits>@phone.barbar.app that never receives mail.

-- Mobile accounts have no inbox, so confirm them on creation.
create or replace function public.confirm_phone_accounts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email like '%@phone.barbar.app' and new.email_confirmed_at is null then
    new.email_confirmed_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.confirm_phone_accounts() from public, anon, authenticated;
drop trigger if exists confirm_phone_accounts on auth.users;
create trigger confirm_phone_accounts before insert on auth.users
  for each row execute function public.confirm_phone_accounts();

-- Keep the internal login address out of the customer's email field.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare real_email text;
begin
  real_email := nullif(lower(left(coalesce(nullif(new.email, ''), new.raw_user_meta_data->>'email', ''), 255)), '');
  if real_email like '%@phone.barbar.app' then real_email := null; end if;
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 100),
    left(coalesce(nullif(new.raw_user_meta_data->>'phone', ''), new.phone), 20)
  )
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'customer') on conflict do nothing;
  insert into public.customer_details (user_id, email, terms_accepted_at)
  values (new.id, real_email, now())
  on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
