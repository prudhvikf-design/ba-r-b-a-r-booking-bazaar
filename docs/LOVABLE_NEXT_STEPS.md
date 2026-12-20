# BaRbaR — database work for Lovable

Project rules say database changes are made in Lovable. Paste the prompt below into
Lovable. Once it's done, the remaining features (offers, tips, reviews, real payment
fields, approval requests, nearby search, activity analytics) can be built on top.

---

## Prompt to paste into Lovable

Please make these database changes for BaRbaR, keeping every existing rule in AGENTS.md
(booking writes only through SECURITY DEFINER functions, money in integer paise,
Asia/Kolkata time, roles only in user_roles, protected salon fields guarded by salons_guard):

1. Apply the existing migration `drizzle/migrations/0005_marketplace_extensions.sql`
   (service categories, staff_services, offers, payments, reviews, tips, salon_costs,
   admin_approval_requests, daily_reports, audit_logs) and regenerate
   `src/integrations/supabase/types.ts`.
2. Add `payment_method` (enum payment_method, default 'pay_at_salon') and
   `finish_by` (time, nullable) columns to `bookings`, and add optional
   `_payment_method` and `_finish_by` arguments to `create_booking`, validated inside
   the function. Keep `_notes` working.
3. Add `latitude` and `longitude` (numeric, nullable) to `salons`, editable by the owner,
   plus a `nearby_salons(_lat, _lng, _radius_km)` function returning active, non-demo
   salons with distance in km, ordered by distance.
4. Add a `staff_code` (unique, short, human-readable, e.g. EMP-0001) to `staff` and a
   `booking_code` (unique, e.g. BRB-000123) to `bookings`, generated on insert.
5. Add `phone` and `portfolio_urls text[]` to `staff` (owner-editable).
6. Make `staff_services` enforce that staff and service belong to the same salon.
7. Add a `create_review(_booking_id, _rating, _scale, _text, _photo_urls, _video_url)` and
   `add_tip(_booking_id, _amount_paise)` SECURITY DEFINER function, allowed only for the
   customer of a completed booking, and update salon rating/review_count from reviews.
8. Create storage buckets `review-media` and `staff-portfolio` with policies: customers
   upload to their own folder, owners upload for their own salon's staff, public read.
9. Add a `salon_events` table (salon_id, event: 'view' | 'search', service_category,
   city, created_at) with an insert-only RPC callable by anyone and no personal data,
   plus admin and owner read access to their own salon's counts.
10. Add a daily scheduled job that writes a row to `daily_reports` with totals for
    customers, bookings, completed services, revenue, most booked salon and most popular
    service, and audit-log triggers on salons, services, offers and bookings status changes.
