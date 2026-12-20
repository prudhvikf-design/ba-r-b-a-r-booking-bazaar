# BaRbaR roadmap

## Current requests
- [ ] Add customer-facing AI recommendations that match service, style and area to listed salons/services
- [ ] Confirm requested `/owner` search/social metadata before changing its page metadata

## Existing application baseline
- [x] Backend schema, roles, RLS, booking RPCs, demo seed
- [x] Landing, auth, search, salon detail, booking flow, bookings history, profile
- [x] Owner dashboard (profile, services, staff, hours, appointments)
- [x] Admin dashboard (overview, customers, salons, services, bookings)
- [x] Fix strict type errors so the preview builds
- [x] Launch-readiness QA pass: run test/lint/build; review booking flow, auth redirects, history, owner dashboard, salon approval, role/RLS (admin-only role grants, owner protected fields & cross-owner, customer-only cancel/reschedule, public sees active salons only)
- [x] Block bookings at demo salons (DB + UI), keep demo labels clear
- [x] Record architecture rules in AGENTS.md
- [x] Owner action: make the first admin account (granted)
- [x] Secure admin sign-in at /admin/login with server-side role check; roles table locked to direct writes
- [x] Add real +91 SMS OTP customer sign-in while preserving email/password and owner access (SMS delivery awaits provider setup)
- [x] Persist registration name, phone, email and consent with customer/admin-only privacy
- [x] Expand admin Customers with registration date, account status and booking history
- [x] Final production build (Vercel, main @ 3b516a7) and logged-out browser check (home, salons, auth, admin login, protected-route redirect)
- [x] SMS OTP setup checklist documented in docs/sms-otp-setup.md

## Added from complete application requirements
- [x] Commit full requirements in docs/COMPLETE_APPLICATION_REQUIREMENTS.md
- [x] Add migration 0005 for service categories, staff-to-service assignment, offers, payments and payment modes (online/pay-at-salon/cash/UPI), reviews with text/photo/video fields and five/ten rating scale, tips, salon costs, approval requests, daily report storage, audit logs, and RLS policies
- [ ] Connect new tables to owner/customer/admin UI and verified end-to-end workflows
- [ ] Implement scheduled daily-report generation and audit-event triggers
- [ ] Implement media upload/storage policies for review photos/videos and staff portfolios
- [ ] Implement real online payment provider integration and server-side payment verification
- [ ] Ensure staff-to-service assignments enforce same-salon ownership in database policies
- [x] Owner Reports tab: employee-wise services, customers, revenue, cancelled/no-show, top performer, service-wise and daily income, date filters and CSV export (from bookings)
- [ ] Add tips, ratings and discounts to employee reports (needs migration 0005 live)
- [x] Search sorts: top rated, most reviewed, lowest price, highest price
- [ ] Add location/distance-based search (needs salon coordinates in the database)
- [x] Booking flow: payment choice (pay at salon/cash/UPI), finish-by time and instructions, sent to the owner in the booking note; stylist photo, experience and skills; booking ID on owner list
- [x] Admin Reports tab: salon-wise bookings/revenue/customers, most booked and highest-revenue salon, service, category and city trends, daily report, CSV
- [ ] Move payment method and finish-by into real booking columns (prompt in docs/LOVABLE_NEXT_STEPS.md)
- [ ] Run migration against target Supabase project, then run lint, tests, production build and signed-in workflow QA

## External setup / owner actions
- [ ] Signed-in browser check (booking, history, owner dashboard, admin) — needs a test account
- [ ] Connect an SMS provider in Lovable Cloud after DLT registration (owner action)
- [ ] Approve at least one real salon so search shows listings (owner/admin action)
- [ ] Configure payment provider credentials securely in deployment environment (never commit secrets)

## Moved to own Supabase on Vercel (20 Dec 2026)
- [x] New Supabase project via Vercel Marketplace; migrations 0000–0006 applied; 2 salons copied
- [x] Vercel env vars point at the new project; Google sign-in uses Supabase OAuth
- [ ] Owner: sign up again, then grant admin and link the copied salons to the account
- [ ] Owner: enable Google and phone (SMS) providers in Supabase Auth; set Site URL to the Vercel domain
- [ ] Build screens: offers, tips, reviews with media, nearby search, staff phone/portfolio, approvals queue, leads analytics, daily reports, audit log

## Completed 20 Dec 2026 (own Supabase)
- [x] Mobile + password accounts; Customer / Salon owner registration; role-separated dashboards (admin sees all)
- [x] Offers (owner tab, customer home + salon page)
- [x] Staff: mobile, photo, portfolio, EMP codes, service assignment
- [x] Reviews (5/10, text, photos, video) and tips; tips and ratings in staff reports
- [x] Salon logo, cover upload, photo gallery, state, map location; Near me search with distance; Tirupati first
- [x] Approval queue with private documents and notes; owner Leads and Revenue/profit tabs; admin Activity, Daily reports (nightly job), Audit log

## Still open
- [ ] Online payments (Razorpay account + keys needed)
- [ ] SMS / WhatsApp / email notifications (provider needed)
- [ ] Android APK build and Play Store listing
- [ ] Password reset for mobile accounts (needs SMS provider)
