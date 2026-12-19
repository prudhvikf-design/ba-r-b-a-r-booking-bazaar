# BaRbaR roadmap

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
- [ ] Signed-in browser check (booking, history, owner dashboard, admin) — needs a test account
- [ ] Connect an SMS provider in Lovable Cloud after DLT registration (owner action)
- [ ] Approve at least one real salon so search shows listings (owner/admin action)
