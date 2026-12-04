# Ba R B A R Booking Bazaar

Build a production-minded, mobile-first full-stack web application named BaRbaR for salon and barber discovery and appointment booking in India. Use a premium black, warm gold, and white visual identity, polished responsive layouts, accessible controls, and clear empty/loading/error states.

Create these complete user-facing areas:
1) Public landing page with BaRbaR branding, hero, search by city/area, featured salons, popular services, how it works, and clear sign-in/register actions.
2) Customer authentication and profile flow; customer home; salon discovery/search and filters; salon detail with photos/placeholders, address, opening hours, service menu, prices in INR, durations, barber/staff profiles; booking flow selecting service, staff (optional), date and available time; booking confirmation; upcoming/past booking history; cancel/reschedule actions with sensible confirmation.
3) Salon-owner dashboard with salon profile editing, service and price management, staff management, opening hours, and appointment list/status updates.
4) Admin dashboard with overview metrics and management screens for customers, salons, services, and bookings.
5) Role-aware navigation for customer, salon owner, and admin. Never expose admin functions to ordinary users.

Use a real persistent backend and secure authentication if the available Lovable backend is enabled. Create normalized database structures for profiles/roles, salons, staff, services, bookings, and opening hours; enforce ownership and role access server-side with row-level security. Booking creation must validate salon/service/staff availability and prevent double booking. Store money as integer paise or a safe numeric INR amount. Do not add payment processing yet; mark bookings as pending/confirmed and leave payments as a clearly future integration.

Seed clearly labeled demo salon/service/staff data so the preview is useful immediately, but do not represent demo records as real businesses. Add form validation, responsive mobile-first styling, and realistic sample content relevant to India. Do not hardcode secrets. If backend provisioning or any external configuration requires owner action, implement the UI and explain exactly what remains. Prioritize a working end-to-end demo flow over decorative complexity.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://ba-r-b-a-r-booking-bazaar.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/d62c55cf-949a-4ae4-ba66-a688b42aaff7).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## One-time code sign-in (OTP)

Customers can sign in or register on `/auth` with a one-time code instead of a password.

- **Email code (free):** uses the built-in auth email. The built-in sender allows only a few emails an hour, so for real traffic connect a free SMTP service (for example Brevo) in Lovable Cloud auth settings. To show a typed code, the magic-link email template should include `{{ .Token }}`; otherwise the email's sign-in link still works.
- **Mobile code (Firebase, first 10 SMS a day free):** Firebase sends and checks the SMS. The server (`src/lib/phone-auth.functions.ts`) verifies Firebase's ID token and then signs the person into their normal BaRbaR account, so roles and row-level security are unchanged. Phone-only accounts get an internal `@phone.barbar.invalid` address that the app shows as the mobile number.

### Turning on mobile OTP (owner, one time)

1. Create a project at https://console.firebase.google.com. Firebase needs the Blaze (pay as you go) plan for SMS; the first 10 SMS a day are free, after that each SMS to India is charged. Set a budget alert.
2. Authentication → Sign-in method → enable **Phone**. Under SMS region policy, allow only India.
3. Authentication → Settings → Authorized domains → add `ba-r-b-a-r-booking-bazaar.lovable.app` (and any custom domain).
4. Project settings → Your apps → add a Web app and copy its config into these environment variables (public web config, not secrets): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.

Until those are set, choosing Mobile tells customers to use email.

## Dashboards and apps

- Customer: `/home` (Android app "BaRbaR Customer"). Customers verify their mobile number by OTP before browsing salons once Firebase is configured.
- Salon owner: `/owner` (Android app "BaRbaR Salon"): appointments, customers, insights, services, team, hours, profile.
- Admin: `/admin/login` then `/admin`. Backend: `/admin/login` then `/backend` (live controls, health, sign-ups, data checks). Neither is linked from the public apps.
- Live controls on `/backend` are stored in `public.app_settings` and pushed to open screens through Supabase realtime. The table is created through Lovable; until then defaults apply.
- Android: `.github/workflows/android-apk.yml` builds debug APKs for both apps, and signed Play Store bundles (AAB) when `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` are set as repository secrets.

## Administrator access

- Admins sign in at `/admin/login` with email and password. After sign-in the server validates the session and checks the `admin` role in the database; non-admin accounts are signed out and refused.
- `/admin` re-checks the role on the server before loading, and every admin action is enforced again by the database.
- Nobody can give themselves a role: new accounts only get `customer`, the roles table accepts no direct writes from the app, and roles change only through the admin-checked `admin_set_role` function.

### Provisioning the first admin (one-time, no hardcoded credentials)

1. The person who will be admin registers a normal account at `/auth` and confirms their email.
2. The project owner grants the role once, from Lovable Cloud (ask the Lovable agent in chat, or run in the backend's SQL runner), replacing the email:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = lower('person@example.com')
   on conflict do nothing;
   ```
3. The admin sets their own password privately: on `/admin/login`, enter the email and choose "Email me a setup link". The one-time link opens `/reset-password`; after saving, other sessions are signed out, the server re-checks the admin role and opens `/admin`.
4. Further admins are added by an existing admin in Admin → Customers. Admins cannot remove their own admin role.

Never share or store admin passwords in code, chat or documents.
