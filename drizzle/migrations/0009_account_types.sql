-- Register as a customer (default) or a salon owner. An owner account still needs its
-- salon approved by an admin before customers can see or book it. Admin is never self-assigned.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare real_email text; acct text;
begin
  real_email := nullif(lower(left(coalesce(nullif(new.email, ''), new.raw_user_meta_data->>'email', ''), 255)), '');
  if real_email like '%@phone.barbar.app' then real_email := null; end if;
  acct := coalesce(new.raw_user_meta_data->>'account_type', 'customer');
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 100),
    left(coalesce(nullif(new.raw_user_meta_data->>'phone', ''), new.phone), 20)
  )
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role)
  values (new.id, case when acct = 'salon_owner' then 'salon_owner'::public.app_role else 'customer'::public.app_role end)
  on conflict do nothing;
  insert into public.customer_details (user_id, email, terms_accepted_at)
  values (new.id, real_email, now())
  on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
