# PrintFlow Row Level Security (RLS) & Security Architecture

## Core Security Guarantees

1. **RLS Enabled Everywhere**: All 15 tables in `public` have `ENABLE ROW LEVEL SECURITY` enforced via `supabase/migrations/202612240002_rls_policies.sql`.
2. **No Service Role Key in Browser**: `SUPABASE_SERVICE_ROLE_KEY` is used strictly in server-only modules (`lib/supabase/admin.ts`) and Supabase Edge Functions. It is never placed in `NEXT_PUBLIC_*` variables.
3. **No Public Admin Registration**: `on_auth_user_created` always sets `profiles.role = 'customer'`, and `trg_profiles_prevent_role_escalation` blocks any non-privileged role changes.

---

## Security-Definer Authorization Helpers

| Function | Purpose |
| :--- | :--- |
| `public.is_super_admin()` | Returns `true` iff `auth.uid()` has `profiles.role = 'super_admin'`. |
| `public.is_shop_member(target_shop_id)` | Returns `true` iff `auth.uid()` is an active member (`owner` or `staff`) of a non-deleted shop. |
| `public.is_shop_owner(target_shop_id)` | Returns `true` iff `auth.uid()` has `role = 'owner'` in `shop_members` for `target_shop_id`. |
| `public.current_customer_id()` | Returns the `customers.id` linked to `auth.uid()`. |

---

## Policy Matrix

| Table | `anon` | Customer (`authenticated`) | Shop Owner / Staff (`shop_members`) | Super Admin |
| :--- | :--- | :--- | :--- | :--- |
| `profiles` | None | Read/update own row (cannot change `role`) | Read/update own row (cannot change `role`) | Full read/update |
| `shops` | Read `status = 'active'` only | Read `status = 'active'` | Read assigned shop; owner can update profile | Full CRUD |
| `shop_members` | None | None | Read own shop memberships | Full CRUD |
| `shop_settings` | Read if shop `active` | Read if shop `active` | Read/update own `shop_id` only | Full read/update |
| `shop_pricing` | Read if shop `active` | Read if shop `active` | Read/update own `shop_id` only | Full read/update |
| `shop_machines` | None | None | Owner manages own `shop_id`; staff reads | Full CRUD |
| `customers` | None | Read/insert/update own record | Read only customers with orders at own `shop_id` | Full read |
| `orders` | None | Read own; insert only if `phone_verified = true` and target shop is `active` + `accepting_orders = true` | Read/update own `shop_id` orders (only while shop is `active`) | Full read |
| `order_items` | None | Read/insert for own orders | Read own `shop_id` | Full read |
| `order_documents` | None | Read/insert for own orders | Read own `shop_id` **only when `deleted_at IS NULL`** | Full read |
| `customer_documents` | None | **Exclusive CRUD** for own `user_id` | **No access** | **No access by default** |
| `order_status_history` | None | Read/append for own orders | Read/append for own `shop_id` | Full read |
| `payments` | None | Read for own orders | Read/manage for own `shop_id` | Full read |
| `notifications` | None | Read/mark read own notifications | Read/mark read own shop notifications | Read admin alerts |
| `admin_audit_logs` | None | None | None | Read & insert (`actor_user_id = auth.uid()`) |

---

## Bootstrapping the First Super Administrator

Never expose an admin signup form. Provision the first Super Admin manually in Supabase:

1. Create the user in **Supabase Dashboard -> Authentication -> Users** (or via Auth Admin API) with email & strong password.
2. Promote that user once in the **Supabase SQL Editor**:

```sql
UPDATE public.profiles
SET role = 'super_admin',
    full_name = 'Platform Administrator'
WHERE email = 'admin@yourdomain.com';
```

3. Verify with `SELECT id, email, role FROM public.profiles WHERE role = 'super_admin';`.
