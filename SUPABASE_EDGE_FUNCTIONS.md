# PrintFlow Supabase Edge Functions Guide

Privileged multi-tenant operations and scheduled cleanups run in Supabase Edge Functions (Deno runtime) using `SUPABASE_SERVICE_ROLE_KEY`, keeping all secrets completely out of browser code.

---

## Planned Edge Functions (`supabase/functions/`)

| Function Name | Trigger / Auth | Responsibility |
| :--- | :--- | :--- |
| `admin-manage-shop` | HTTP POST/PATCH/DELETE + Validated JWT (`profiles.role === 'super_admin'`) | Creates a new shop + owner Auth user + `shop_members` link + triggers default settings/pricing; handles shop suspension, reactivation, safe deletion, and writes to `admin_audit_logs`. |
| `admin-reset-owner-password` | HTTP POST + Validated JWT (`profiles.role === 'super_admin'`) | Initiates password recovery link or sets a temporary password via `auth.admin` and logs the operation in `admin_audit_logs`. |
| `cleanup-expired-documents` | Scheduled Cron (`pg_cron` + `pg_net`) protected by `CRON_SECRET` bearer header | Calls `public.get_expired_order_documents(100)`, removes expired files from the `order-documents` bucket, updates `order_documents.deleted_at` & `deletion_status`, and sweeps abandoned unlinked uploads (>24h). **Never touches `customer-vault`.** |

---

## Manual Deployment & Cron Activation (When Ready)

1. Link your Supabase project:
   ```bash
   supabase link --project-ref <your-project-ref>
   ```
2. Set Edge Function secrets:
   ```bash
   supabase secrets set CRON_SECRET=<strong-random-secret>
   ```
3. Deploy Edge Functions:
   ```bash
   supabase functions deploy admin-manage-shop
   supabase functions deploy admin-reset-owner-password
   supabase functions deploy cleanup-expired-documents
   ```
4. Enable `pg_cron` and `pg_net` in **Supabase Dashboard -> Database -> Extensions**, then schedule hourly execution in SQL Editor:
   ```sql
   SELECT cron.schedule(
     'printflow-cleanup-expired-documents',
     '0 * * * *',
     $$
     SELECT net.http_post(
       url := 'https://<your-project-ref>.supabase.co/functions/v1/cleanup-expired-documents',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'Authorization', 'Bearer <CRON_SECRET>'
       ),
       body := '{}'::jsonb
     );
     $$
   );
   ```
