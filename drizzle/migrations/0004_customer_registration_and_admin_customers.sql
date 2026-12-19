create table public.customer_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email text,
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_details_email_length check (email is null or char_length(email) <= 255),
  constraint customer_details_email_format check (email is null or email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);

grant select, update on public.customer_details to authenticated;
grant all on public.customer_details to service_role;
alter table public.customer_details enable row level security;

create policy "Own customer details or admin readable"
on public.customer_details for select to authenticated
using (user_id = (select auth.uid()) or public.has_role((select auth.uid()), 'admin'));

create policy "Own customer details update"
on public.customer_details for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

insert into public.customer_details (user_id, email)
select p.id, nullif(lower(u.email), '')
from public.profiles p
join auth.users u on u.id = p.id
on conflict (user_id) do nothing;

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
    nullif(lower(left(coalesce(nullif(new.email, ''), new.raw_user_meta_data->>'email', '')), 255), ''),
    case when new.raw_user_meta_data->>'terms_accepted' = 'true' then now() else null end
  )
  on conflict (user_id) do nothing;
  return new;
end $$;

create or replace function public.complete_customer_registration(
  _full_name text,
  _email text,
  _terms_accepted boolean
) returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  verified_phone text;
begin
  if uid is null then raise exception 'Please sign in first'; end if;
  if char_length(trim(_full_name)) < 2 or char_length(trim(_full_name)) > 100 then
    raise exception 'Enter a valid full name';
  end if;
  if _email is null or char_length(trim(_email)) > 255 or trim(_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid email address';
  end if;
  if _terms_accepted is not true then raise exception 'Consent is required'; end if;

  select u.phone into verified_phone from auth.users u where u.id = uid;
  if verified_phone is null or verified_phone !~ '^\+91[6-9][0-9]{9}$' then
    raise exception 'A verified Indian mobile number is required';
  end if;

  update public.profiles
  set full_name = trim(_full_name), phone = verified_phone, updated_at = now()
  where id = uid;
  if not found then raise exception 'Customer profile not found'; end if;

  insert into public.customer_details (user_id, email, terms_accepted_at)
  values (uid, lower(trim(_email)), now())
  on conflict (user_id) do update set
    email = excluded.email,
    terms_accepted_at = coalesce(public.customer_details.terms_accepted_at, excluded.terms_accepted_at),
    updated_at = now();
end $$;

create or replace function public.admin_list_customers()
returns table (
  id uuid,
  full_name text,
  phone text,
  email text,
  registered_at timestamptz,
  account_status text,
  roles public.app_role[],
  bookings json
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Not authorised'; end if;
  return query
    select
      p.id,
      p.full_name,
      p.phone,
      coalesce(cd.email, u.email)::text as email,
      p.created_at as registered_at,
      case
        when u.deleted_at is not null then 'deleted'
        when u.banned_until is not null and u.banned_until > now() then 'suspended'
        else 'active'
      end as account_status,
      coalesce((select array_agg(r.role order by r.role) from public.user_roles r where r.user_id = p.id), '{}') as roles,
      coalesce((
        select json_agg(
          json_build_object(
            'id', b.id,
            'start_at', b.start_at,
            'end_at', b.end_at,
            'status', b.status,
            'service_name', b.service_name,
            'price_paise', b.price_paise,
            'salon_name', s.name
          ) order by b.start_at desc
        )
        from public.bookings b
        join public.salons s on s.id = b.salon_id
        where b.customer_id = p.id
      ), '[]'::json) as bookings
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.customer_details cd on cd.user_id = p.id
    where exists (select 1 from public.user_roles cr where cr.user_id = p.id and cr.role = 'customer')
    order by p.created_at desc;
end $$;

revoke execute on function public.complete_customer_registration(text, text, boolean) from public, anon;
revoke execute on function public.admin_list_customers() from public, anon;
grant execute on function public.complete_customer_registration(text, text, boolean) to authenticated, service_role;
grant execute on function public.admin_list_customers() to authenticated, service_role;