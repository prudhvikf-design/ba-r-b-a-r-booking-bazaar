> [!IMPORTANT]
> Since 20 Dec 2026 BaRbaR's database is its own Supabase project (ref
> `nntdpcbbaiyhdqkvrmmc`), installed through the Vercel Marketplace and linked to
> the Vercel project with the `BARBAR_` env prefix. It is no longer Lovable
> Cloud. Schema changes are new files in `drizzle/migrations/` applied to that
> project; then regenerate `src/integrations/supabase/types.ts`. Secrets live in
> Vercel and Supabase, never in the repo (`.env` holds only the public URL and
> publishable key). Do not force-push or rewrite published history.

## Project rules (BaRbaR)

- All booking writes (create, reschedule, cancel, status change) go through SECURITY DEFINER SQL functions; `bookings` has no INSERT/UPDATE/DELETE policies. Why: slot, hours, overlap and ownership checks must be enforced server-side in one place.
- `_resolve_booking_slot` is the single validator for new/rescheduled times and refuses salons that are not active or are flagged `is_demo`. Why: demo listings must never take real bookings; `get_available_slots` may still show preview times.
- Protected salon fields (status, owner, slug, rating, review count, demo flag) are guarded by the `salons_guard` trigger; only admins may change them. Why: owners must not self-approve or alter trust signals.
- Roles live only in `user_roles`, changed only via `admin_set_role` (admin-checked). Why: prevent privilege escalation.
- Admin UI access is verified by the `verifyAdminAccess` server function (bearer-validated, DB role check) on `/admin/login` and `/admin`; the first admin is granted once by the owner with a direct database insert, never via app code. Why: no client-trusted roles and no public self-assignment path.
- Money is stored as integer paise and times are interpreted in Asia/Kolkata. Why: avoid float rounding and timezone drift.
- Code must satisfy the strict tsconfig (`exactOptionalPropertyTypes`, bracket access on index signatures); omit optional RPC args with conditional spreads instead of passing `undefined`.
- Customer email and consent live in `customer_details`, readable only by that customer or an admin; admin customer history comes only from the admin-checked `admin_list_customers` RPC. Why: salon owners need booking contacts but must not receive customers' private registration records.
- Reviews and tips are written only through `create_review` and `add_tip` (completed bookings, the booking's customer); salon rating is recalculated by `refresh_salon_rating`, which sets `barbar.system` so `salons_guard` lets it through.
- Bookings carry `payment_method`, `finish_by` and a generated `booking_code` (BRB-…); staff get a generated `staff_code` (EMP-…). Online payment is refused until a provider is integrated.
