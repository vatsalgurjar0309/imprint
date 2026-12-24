# PrintFlow Database Schema Documentation

All SQL migrations are located in `supabase/migrations/` and must be applied in chronological order:

1. `202612240001_initial_schema.sql` — Tables, constraints, sequences, indexes, and initialization triggers
2. `202612240002_rls_policies.sql` — Row Level Security policies and privilege guards
3. `202612240003_storage_buckets.sql` — Storage buckets and storage object RLS policies
4. `202612240004_retention_and_cron.sql` — Document retention scheduling trigger and cleanup query helper

---

## Tables Overview

| Table | Purpose | Multi-Tenant Key |
| :--- | :--- | :--- |
| `profiles` | App user profile linked 1:1 to `auth.users` (`super_admin`, `shop_owner`, `shop_staff`, `customer`) | `id` (Auth UID) |
| `shops` | Independent photocopy shop tenant records (`slug`, `shop_code`, `status`) | `id` (`shop_id`) |
| `shop_members` | Maps authenticated owners/staff to their authorized `shop_id` | `shop_id`, `user_id` |
| `shop_settings` | Shop order acceptance, stapling support, retention days (`0,1,3,5,7`), notification preferences | `shop_id` |
| `shop_pricing` | Per-shop B&W/Colour, paper size, stapling, and service charge rates | `shop_id` |
| `shop_machines` | Printer/copier machines configured per shop (defaults: `M1`, `M2`, `M3`) | `shop_id` |
| `customers` | Mobile-verified customers (`phone_number`, `phone_verified`, optional `user_id`) | `id`, `user_id` |
| `orders` | Customer printing orders with snapshot pricing breakdown and lifecycle timestamps | `shop_id`, `customer_id` |
| `order_items` | Line-item breakdown for extensible services per order | `order_id`, `shop_id` |
| `order_documents` | Temporary shop-accessible documents (`storage_path`, `deletion_scheduled_at`, `deleted_at`) | `order_id`, `shop_id` |
| `customer_documents` | Optional Customer Document Vault (strictly isolated from `order_documents` and shop retention) | `customer_id`, `user_id` |
| `order_status_history` | Audit trail of every order status transition | `order_id`, `shop_id` |
| `payments` | Counter/digital payment status tracking per order | `order_id`, `shop_id` |
| `notifications` | In-app notifications and future SMS/WhatsApp delivery log | `recipient_user_id`, `shop_id` |
| `admin_audit_logs` | Immutable Super Admin audit trail (shop creation, suspension, password resets) | `actor_user_id` |

---

## Automated Database Triggers

1. **`trg_shops_initialize_defaults` (`AFTER INSERT ON public.shops`)**
   - Automatically provisions default `shop_settings`, `shop_pricing`, and 3 `shop_machines` (`M1`, `M2`, `M3`) whenever a shop is inserted.
2. **`on_auth_user_created` (`AFTER INSERT ON auth.users`)**
   - Automatically creates a `profiles` record with `role = 'customer'`. Any client-supplied metadata cannot elevate a user to `shop_owner` or `super_admin`.
3. **`trg_profiles_prevent_role_escalation` (`BEFORE UPDATE ON public.profiles`)**
   - Blocks non-service-role and non-super-admin sessions from modifying `profiles.role`.
4. **`trg_orders_schedule_document_deletion` (`AFTER UPDATE OF status ON public.orders`)**
   - Computes `deletion_scheduled_at` on `order_documents` whenever an order transitions to `completed`, `rejected`, or `cancelled`.

---

## Inspection Before Applying to an Existing Database

Before running any migration against an existing Supabase database, inspect existing tables and functions in the Supabase SQL Editor:

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
```

All `CREATE TABLE`, `CREATE SEQUENCE`, and `CREATE INDEX` statements use `IF NOT EXISTS` to avoid destructive overwrites.
