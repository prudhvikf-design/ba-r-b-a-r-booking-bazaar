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
- [ ] Finish browser verification and final production build; unit tests passed and SMS setup checklist documented (paused: workspace credits exhausted)
