-- Admin "Customers" list shows every account (customers and salon owners), so admins can
-- manage roles and send password reset links to owners too.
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
      coalesce(cd.email, case when u.email like '%@phone.barbar.app' then null else u.email end)::text as email,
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
    order by p.created_at desc;
end $$;
