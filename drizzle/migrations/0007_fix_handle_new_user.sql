-- Fix a misplaced bracket in handle_new_user: left() was called with one argument,
-- which made every new sign-up fail with "Database error saving new user".
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 100),
    left(coalesce(nullif(new.raw_user_meta_data->>'phone', ''), new.phone), 20)
  )
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'customer') on conflict do nothing;
  insert into public.customer_details (user_id, email, terms_accepted_at)
  values (
    new.id,
    nullif(lower(left(coalesce(nullif(new.email, ''), new.raw_user_meta_data->>'email', ''), 255)), ''),
    case when new.raw_user_meta_data->>'terms_accepted' = 'true' then now() else null end
  )
  on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
