-- Private documents for salon approval (ID, shop licence, GST). Owners upload to
-- salon-documents/<salon id>/...; only that owner and admins can read them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salon-documents', 'salon-documents', false, 10485760,
  array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy "Owners upload salon documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'salon-documents' and public.owns_salon(((storage.foldername(name))[1])::uuid));
create policy "Owners and admins read salon documents" on storage.objects for select to authenticated
  using (bucket_id = 'salon-documents'
    and (public.has_role(auth.uid(), 'admin') or public.owns_salon(((storage.foldername(name))[1])::uuid)));

-- The owner attaches documents (storage paths) to the salon's pending approval request.
create or replace function public.owner_submit_documents(_salon_id uuid, _paths text[])
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not public.owns_salon(_salon_id) then raise exception 'Salon not found'; end if;
  if coalesce(cardinality(_paths), 0) > 10 then raise exception 'Up to 10 documents'; end if;
  if exists (select 1 from unnest(_paths) p where p not like _salon_id::text || '/%') then
    raise exception 'Invalid document';
  end if;
  update public.admin_approval_requests
    set documents = to_jsonb(_paths), submitted_at = now()
  where salon_id = _salon_id and decision = 'pending';
  if not found then
    insert into public.admin_approval_requests (salon_id, owner_id, documents)
    values (_salon_id, uid, to_jsonb(_paths));
  end if;
end $$;
revoke execute on function public.owner_submit_documents(uuid, text[]) from public, anon;
grant execute on function public.owner_submit_documents(uuid, text[]) to authenticated;

-- Leads for one salon: visits, bookings, conversion, and what people search for in its city.
-- Counts only; no personal data.
create or replace function public.salon_leads(_salon_id uuid, _from date, _to date)
returns json language plpgsql stable security definer set search_path = public as $$
declare s record; d_start timestamptz; d_end timestamptz;
begin
  if not (public.owns_salon(_salon_id) or public.has_role(auth.uid(), 'admin')) then
    raise exception 'Not authorised';
  end if;
  select * into s from public.salons where id = _salon_id;
  d_start := (_from::timestamp at time zone 'Asia/Kolkata');
  d_end := ((_to + 1)::timestamp at time zone 'Asia/Kolkata');
  return json_build_object(
    'views', (select count(*) from public.salon_events where salon_id = _salon_id and event = 'view'
                and created_at >= d_start and created_at < d_end),
    'bookings', (select count(*) from public.bookings where salon_id = _salon_id
                and created_at >= d_start and created_at < d_end),
    'completed', (select count(*) from public.bookings where salon_id = _salon_id and status = 'completed'
                and start_at >= d_start and start_at < d_end),
    'city_searches', (select count(*) from public.salon_events where event = 'search'
                and lower(coalesce(city, '')) = lower(s.city) and created_at >= d_start and created_at < d_end),
    'searched_categories', (select coalesce(json_agg(x), '[]'::json) from (
        select service_category as category, count(*) as n from public.salon_events
        where event = 'search' and service_category is not null
          and (city is null or lower(city) = lower(s.city))
          and created_at >= d_start and created_at < d_end
        group by service_category order by 2 desc limit 10) x),
    'popular_services', (select coalesce(json_agg(x), '[]'::json) from (
        select service_name as service, count(*) as n from public.bookings
        where salon_id = _salon_id and created_at >= d_start and created_at < d_end
        group by service_name order by 2 desc limit 10) x),
    'daily', (select coalesce(json_agg(x order by x.day), '[]'::json) from (
        select d::date as day,
          (select count(*) from public.salon_events e where e.salon_id = _salon_id and e.event = 'view'
             and (e.created_at at time zone 'Asia/Kolkata')::date = d::date) as views,
          (select count(*) from public.bookings b where b.salon_id = _salon_id
             and (b.created_at at time zone 'Asia/Kolkata')::date = d::date) as bookings
        from generate_series(_from, least(_to, _from + 92), interval '1 day') d) x)
  );
end $$;
revoke execute on function public.salon_leads(uuid, date, date) from public, anon;
grant execute on function public.salon_leads(uuid, date, date) to authenticated;

-- Admin view of approval requests with salon and owner details.
create or replace function public.admin_approval_queue()
returns table (
  request_id uuid, salon_id uuid, salon_name text, salon_slug text, salon_status public.salon_status,
  address text, city text, salon_phone text, services bigint, staff bigint,
  owner_id uuid, owner_name text, owner_phone text, documents jsonb,
  decision text, reviewer_notes text, submitted_at timestamptz, reviewed_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Not authorised'; end if;
  return query
  select r.id, s.id, s.name, s.slug, s.status,
    s.address_line || ', ' || s.area, s.city, s.phone,
    (select count(*) from public.services v where v.salon_id = s.id and v.is_active),
    (select count(*) from public.staff t where t.salon_id = s.id and t.is_active),
    p.id, p.full_name, p.phone, r.documents, r.decision, r.reviewer_notes, r.submitted_at, r.reviewed_at
  from public.admin_approval_requests r
  join public.salons s on s.id = r.salon_id
  left join public.profiles p on p.id = r.owner_id
  order by (r.decision = 'pending') desc, r.submitted_at desc
  limit 200;
end $$;
revoke execute on function public.admin_approval_queue() from public, anon;
grant execute on function public.admin_approval_queue() to authenticated;

-- Existing salons that never got a request (registered before approvals existed).
insert into public.admin_approval_requests (salon_id, owner_id, decision)
select s.id, s.owner_id, case when s.status = 'active' then 'approved' else 'pending' end
from public.salons s
where s.owner_id is not null and not s.is_demo
  and not exists (select 1 from public.admin_approval_requests r where r.salon_id = s.id);
