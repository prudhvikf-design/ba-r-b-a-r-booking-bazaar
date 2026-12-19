# SMS OTP sign-in — setup checklist

The app already has +91 mobile OTP sign-in and registration (`src/routes/auth.tsx`,
`supabase.auth.signInWithOtp({ phone, options: { channel: "sms" } })`).
It checks `/auth/v1/settings` and disables the Mobile OTP tab until phone sign-in
is switched on, so nothing breaks while SMS is not configured.

Codes will only send once an SMS provider is connected in Lovable Cloud.
No code change is needed for any of the providers below.

## 1. Pick a provider

Lovable Cloud (Supabase Auth) supports these. Your provider bills you per SMS.

| Provider | What Lovable asks for | Notes for India |
|---|---|---|
| **Twilio Verify** | Account SID, Auth token, Verify service SID | Easiest: Twilio writes and sends the OTP message for you. Also supports WhatsApp OTP. Usually the costliest per message. |
| **Twilio** | Account SID, Auth token, Content SID, Messaging service SID | You write the SMS template. Needs your own DLT-registered sender for Indian numbers. |
| **TextLocal** | API key, Sender (max 6 chars) | India-focused and cheap. You register the sender ID and template on DLT. |
| **Vonage** | API key, API secret, From | Works for India with DLT registration. |
| **MessageBird (Bird)** | Access key, Originator | Works for India with DLT registration. |

Recommendation for a quick launch: **Twilio Verify**. For lowest cost at scale in
India: **TextLocal** (after DLT registration).

## 2. India DLT registration (needed for every provider except where the provider registers for you)

TRAI requires businesses sending SMS to Indian numbers to register on a DLT portal
(for example Vilpower, Jio, Airtel). Only India-registered businesses can register.

1. Register your business as a **Principal Entity** and get your Entity ID.
2. Register a 6-letter **Sender ID (header)**, for example `BARBAR`, as Transactional / Service.
3. Register the OTP **content template**, matching the app's message exactly, for example:
   `{#var#} is your BaRbaR verification code. It expires in 10 minutes. Do not share it with anyone.`
4. Link your Entity ID, header and template ID inside your SMS provider's dashboard.

Approval usually takes a few working days.

## 3. Turn it on in Lovable Cloud

1. Open Lovable → Cloud → Users → Auth settings → **Phone**.
2. Turn on **Enable phone sign-in**.
3. Set **SMS OTP length = 6** (the app expects 6 digits) and pick an expiry (for example 600 seconds).
4. Set the **SMS template** to exactly the DLT-approved text, using `{{ .Code }}` where `{#var#}` is.
5. Choose the **Active SMS provider** and paste its credentials. Keep them only in Lovable — never in this repo.
6. Optional: add a **test phone number** with a fixed code so you can test without sending real SMS.

## 4. Test

- On `/auth`, choose **Mobile OTP**, enter a +91 number, tap send, enter the code.
- Register a new customer by phone and confirm name and email are saved on `/profile`.
- Confirm the "SMS sign-in isn't available yet" notice is gone.
- Test on both the Lovable site and the Vercel site (both use the same backend).
