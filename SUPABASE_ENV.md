# PrintFlow Environment Variables Guide

Copy `.env.example` to `.env.local` for local development. **Never commit `.env`, `.env.local`, or real secrets to version control.**

---

## Variable Reference

| Variable | Visibility | Where Used | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | `lib/supabase/env.ts` | Supabase project API URL (`https://<ref>.supabase.co`). *(Next.js uses `NEXT_PUBLIC_` instead of `VITE_`.)* |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | `lib/supabase/env.ts` | Supabase public anonymous key (safe for browser; protected by RLS). |
| `NEXT_PUBLIC_APP_URL` | Client & Server | QR code URLs & redirects | Canonical origin URL (e.g., `http://localhost:3000` or `https://printflow.yourdomain.com`). |
| `NEXT_PUBLIC_ENABLE_DEV_OTP_NOTICE` | Client | Customer ordering page | Displays explicit setup notice if Supabase Phone Auth SMS provider is not yet configured. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server / Edge Only** | `lib/supabase/admin.ts`, Edge Functions | Full-privilege admin key. **Never** prefix with `NEXT_PUBLIC_` or `VITE_`. |
| `SUPABASE_PROJECT_URL` | **Server / Edge Only** | `lib/supabase/admin.ts`, CLI scripts | Server-side project URL fallback. |
| `SUPABASE_DB_URL` | **Server / CLI Only** | Supabase CLI / Postgres tools | Direct Postgres connection URI for running migrations. |
| `CRON_SECRET` | **Server / Edge Only** | `cleanup-expired-documents` | Shared bearer token authenticating scheduled `pg_cron` requests. |
| `SMS_PROVIDER` | **Server / Supabase Auth** | Supabase Phone Auth / Notifications | Configured SMS provider (`twilio`, `msg91`, `messagebird`, etc.). |
| `SMS_API_KEY` | **Server / Supabase Auth** | Supabase Phone Auth / Notifications | SMS provider API token configured in Supabase Auth settings or Edge secrets. |

---

## Configuring Supabase Phone Auth (OTP)

1. Open **Supabase Dashboard -> Authentication -> Providers -> Phone**.
2. Enable **Phone** sign-in.
3. Select your SMS provider (e.g., Twilio, MessageBird, Vonage, Textlocal) and enter the provider Account SID / Auth Token / Sender ID.
4. For local testing without sending paid SMS, you can configure **Test Phone Numbers and OTPs** under **Supabase Dashboard -> Authentication -> Providers -> Phone** (never ship hardcoded test bypasses in production app code).
