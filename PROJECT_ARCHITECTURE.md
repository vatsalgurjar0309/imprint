# PrintFlow — Project Architecture & Codebase Audit

## 1. Executive Summary

PrintFlow is a QR-based photocopy and printing order management platform designed to replace manual WhatsApp document sharing for photocopy shops.

Currently, the repository contains a **frontend-only Next.js (App Router) prototype** backed by an in-memory React context (`StoreProvider`) and static seed data (`lib/mock-data.ts`). There is no database, no authentication, no real file storage, no OTP verification, and no Super Admin interface.

This document audits the existing codebase in full and defines the target **multi-tenant SaaS architecture** powered by **Supabase** (PostgreSQL, Row Level Security, Auth, Storage, Edge Functions, and Scheduled Cron).

---

## 2. Codebase Audit (Existing Application)

### 2.1 Folder & File Inventory

```text
app/
  layout.tsx                 # Root HTML, Inter & IBM Plex Mono fonts, wraps app in <StoreProvider>
  globals.css                # Tailwind v4 theme tokens, CSS variables, print poster @media print rules
  page.tsx                   # Public marketing landing page (Hero, Features, How It Works, For Shops, Privacy, Footer)
  not-found.tsx              # Custom 404 page
  login/page.tsx             # Renders <LoginForm />
  shop/[slug]/page.tsx       # Public shop ordering route (currently hard-checks slug === SHOP.slug)
  track/page.tsx             # Public order tracking page (?order=PF-xxxx)
  account/page.tsx           # Customer account view (?tab=orders|vault|settings)
  dashboard/
    layout.tsx               # Wraps all /dashboard/* routes in <DashboardShell>
    page.tsx                 # Shop Overview (/dashboard)
    orders/page.tsx          # New Orders (/dashboard/orders)
    queue/page.tsx           # Printing Queue (/dashboard/queue)
    completed/page.tsx       # Completed & Rejected Orders (/dashboard/completed)
    customers/page.tsx       # Customers directory (/dashboard/customers)
    pricing/page.tsx         # Pricing Settings (/dashboard/pricing)
    qr/page.tsx              # Shop QR Code & Counter Poster (/dashboard/qr)
    analytics/page.tsx       # Shop Analytics (/dashboard/analytics)
    settings/page.tsx        # Shop Profile, Order Acceptance & Retention Settings (/dashboard/settings)

components/
  store-provider.tsx         # In-memory state store for shop, orders, pricing, settings, customer, vault
  site-header.tsx            # Public landing page navbar
  logo.tsx                   # PrintFlow SVG/Lucide logo mark
  section.tsx                # Shared layout primitives: PageHeader, Panel, PanelHeader, EmptyState, ErrorText
  status-badge.tsx           # StatusBadge, PaymentBadge, PriorityBadge
  order-timeline.tsx         # Visual 5-step order progress & rejection timeline
  order-details-dialog.tsx   # Modal with order metadata, price breakdown, and timeline
  document-preview-dialog.tsx# Modal showing simulated Page 1 wireframe preview (no real file rendering)
  auth/login-form.tsx        # Prototype login form (redirects directly to /dashboard without auth)
  customer/
    customer-order.tsx       # 5-step customer ordering flow
    step-card.tsx            # Numbered step card wrapper
    upload-step.tsx          # Drag-and-drop / file picker + sample upload (validates ext & size <= 50 MB)
    preferences-step.tsx     # Color, sides, paper size, copies, page range, collate, staple
    order-summary.tsx        # Live order & itemized price breakdown
    confirmation.tsx         # Order ID confirmation, explicit "Save to vault" opt-in, tracking link
    track-order.tsx          # Lookup by Order ID + 10-digit phone in in-memory orders array
    account-view.tsx         # Customer My Orders, Document Vault (upload/rename/delete/reuse), Settings
  dashboard/
    dashboard-shell.tsx      # Sidebar + sticky topbar shell for shopkeeper dashboard
    stat-card.tsx            # KPI metric card
    overview.tsx             # KPI cards + searchable/filterable Recent Orders table
    new-orders.tsx           # Incoming orders list with Preview, Accept, Reject (with reason)
    printing-queue.tsx       # Queue filters, machine select (M1/M2/M3), urgent flag, status progression
    completed-orders.tsx     # Completed/Rejected tabs, payment filter, Mark Paid action
    customers.tsx            # Derived customer aggregation from orders + order history modal
    pricing-settings.tsx     # Editable pricing form + live example breakdown
    qr-code.tsx              # QRCodeCanvas PNG download, Copy Shop Link, printable A4 counter poster
    analytics.tsx            # 7-day bar chart, completed vs rejected ratio, printing mix breakdown
    shop-settings.tsx        # Shop profile form, acceptingOrders/stapleSupported switches, retention radio

lib/
  types.ts                   # Core TypeScript interfaces (Order, Pricing, Shop, ShopSettings, VaultDocument, etc.)
  pricing.ts                 # Authoritative pure pricing & page-range parsing logic (DEFAULT_PRICING, calculatePrice)
  documents.ts               # Supported extensions (.pdf, .doc, .docx, .jpg, .jpeg, .png) & mock page estimation
  format.ts                  # INR currency formatting, Indian phone normalization, date/relative time helpers
  mock-data.ts               # Hardcoded SHOP, MACHINES, DEFAULT_SETTINGS, DEMO_CUSTOMER, SEED_VAULT, 25 seed orders
  utils.ts                   # cn() className utility

components/ui/               # shadcn/ui (base-nova / @base-ui/react) primitives
public/                      # Favicons and placeholder assets
```

### 2.2 Current Technology Stack & Dependencies

From `package.json`:
- **Framework**: Next.js `16.4.6` (App Router)
- **UI Library**: React `^19`, React DOM `^19`
- **Language**: TypeScript `5.7.3` (`strict: true`, though `next.config.mjs` currently sets `typescript.ignoreBuildErrors: true`)
- **Styling**: Tailwind CSS `^4.3.3` (`@tailwindcss/postcss`), `tw-animate-css`, `shadcn` `^4.11.0`, `class-variance-authority`, `clsx`, `tailwind-merge`
- **Component Primitives**: `@base-ui/react` `^1.5.0`
- **Icons & QR**: `lucide-react` `^1.16.0`, `qrcode.react` `^4.2.0`
- **Telemetry**: `@vercel/analytics` `1.6.1`
- **Package Manager**: `pnpm@12.3.4`

**Packages to Add for Full-Stack Implementation**:
- `@supabase/supabase-js` and `@supabase/ssr` (browser, server components, route handlers, and Next.js proxy/middleware session management)
- `pdf-lib` (or lightweight client/server PDF page counter so uploaded PDFs report real page counts instead of `Math.round(sizeKb / 90)`).

### 2.3 Frontend-Only Components & Mock Data Audit

| Area | Current Implementation | Gap / Required Change |
| :--- | :--- | :--- |
| **State & Persistence** | `StoreProvider` (`components/store-provider.tsx`) initializes `useState` from `lib/mock-data.ts`. Refreshing resets all changes. | Replace with Supabase queries, Server Actions / Route Handlers, and Realtime subscriptions scoped to the active tenant/user. |
| **Authentication** | `LoginForm` (`components/auth/login-form.tsx`) pre-fills demo credentials and calls `router.push('/dashboard')`. | Implement real Supabase Auth (email/password for Shop Owners & Super Admin; Phone OTP for Customers) with role-based route protection. |
| **Multi-Tenancy** | `app/shop/[slug]/page.tsx` checks `if (slug !== SHOP.slug) notFound()`. Only one shop (`shop-1`) exists. | Fetch shop dynamically by `slug` from Supabase (`shops` + `shop_settings` + `shop_pricing`). Reject inactive/suspended shops cleanly. |
| **Super Admin Panel** | Does not exist. | Build `/admin` interface for platform overview, shop creation, owner provisioning, status management, analytics, and audit logs. |
| **Mobile OTP** | `CustomerOrder` (`components/customer/customer-order.tsx`) collects name & phone with no OTP verification. | Integrate Supabase Phone Auth OTP step before order submission; require verified session/phone before creating an order. |
| **Document Upload & Preview** | `UploadStep` reads `File` metadata only, estimates pages from byte size (`mockDocumentFromFile`), and never uploads file bytes. `DocumentPreviewDialog` draws grey placeholder bars. | Upload actual files to private Supabase Storage (`order-documents`), count real PDF/image pages, and render real signed-URL previews (PDF iframe/object + image viewer + download fallback for DOC/DOCX). |
| **Order Tracking** | `TrackOrder` searches the client-side `orders` array by `id` + `phone`. | Verify via authenticated customer session or secure server-side lookup endpoint / RPC that returns only sanitized status info after verification, never exposing document URLs publicly. |
| **Customer Vault** | `AccountView` stores `VaultDocument[]` in memory for `DEMO_CUSTOMER`. | Back with `customer_documents` table + `customer-vault` private bucket, gated by verified customer Auth (`auth.uid()`). |
| **Pricing Calculation** | `lib/pricing.ts` is well-structured and pure (`calculatePrice`, `parsePageRange`). | Keep `lib/pricing.ts` as shared calculation logic for live UI previews **and** enforce authoritative recalculation server-side during order submission. |
| **Document Retention** | `ShopSettings` toggles `retentionDays` (`0|1|3|5|7`) in memory only. | Persist in `shop_settings`, compute `deletion_scheduled_at` on completion/rejection, and run a scheduled Edge Function via Supabase Cron to purge expired files from `order-documents`. |

### 2.4 UI & Color System Audit (Part 3 Alignment)

The layout, spacing, typography (`Inter` + `IBM Plex Mono`), and component structure are clean and mobile-friendly and will be preserved. However, `app/globals.css` and `components/status-badge.tsx` need targeted refinements:

1. **Palette (`app/globals.css`)**:
   - Currently `--background` is pure `#ffffff`, `--sidebar` is `#ffffff`, and `--primary` is `#3b6ea5`.
   - **Target**:
     - Page background: very light grey / off-white (`#f6f7f9`) instead of stark white across app shells.
     - Cards / panels: crisp white (`#ffffff`) with subtle `#e2e6eb` borders and restrained `0 1px 2px` shadows.
     - Primary: muted navy blue (`#1e3a5f`), with crisp white foreground.
     - Secondary / Accent: soft slate blue (`#eef2f7` / `#4a6b8c`).
     - Text: dark charcoal (`#1f2328`) and muted slate (`#5a6573`).
     - Sidebar: subtle surface distinction (`#f1f4f8` or `#f8fafc` with `#e2e6eb` right border) and clear active navigation state (soft slate/navy tint + left accent or bold navy text).
2. **Status Badge Colors (`components/status-badge.tsx`)**:
   - Currently `new` uses blue (`info-soft`) and `printing` uses amber (`warning-soft`).
   - **Target (per Part 3 requirements)**:
     - **Amber** for pending (`new`) orders.
     - **Muted blue** for processing (`accepted`, `printing`) orders.
     - **Green** for completed (`ready`, `completed`) and successful operations.
     - **Red** for rejected (`rejected`) orders and errors.

---

## 3. Route & Interface Architecture

To preserve all existing working routes while satisfying the SaaS specification:

| Interface | Routes | Access Level |
| :--- | :--- | :--- |
| **Marketing / Public** | `/`, `/login`, `/shop/[slug]`, `/track`, `/account` | Public (with customer Auth required for Vault & personal orders) |
| **Shop Owner Dashboard** | `/dashboard/*` (canonical existing routes) + `/owner/*` (alias/redirect to `/dashboard/*`) | Authenticated `shop_members` (`owner` / `staff`) for active/assigned shop |
| **Super Admin Panel** | `/admin`, `/admin/shops`, `/admin/shops/new`, `/admin/owners`, `/admin/analytics`, `/admin/settings` | Authenticated `profiles.role === 'super_admin'` only |

> Keeping `/dashboard/*` as the canonical shop owner workspace and adding `/owner` -> `/dashboard` routing preserves every existing link and component while fulfilling the `/owner` route requirement.

---

## 4. Proposed Backend & Multi-Tenant Architecture

```text
[Browser / Mobile Client]
   │
   ├── Next.js App Router (SSR + Client Components)
   │     ├── @supabase/ssr (Cookie-based session + Proxy/Middleware auth guard)
   │     └── API Route Handlers (/api/orders, /api/documents/sign, /api/track, etc.)
   │
   └── Supabase Platform
         ├── Supabase Auth (Email/Password for Admin & Owners; Phone OTP for Customers)
         ├── PostgreSQL + Row Level Security (Strict shop_id & user_id isolation)
         ├── Private Storage Buckets (order-documents, customer-vault, shop-assets)
         ├── Edge Functions
         │     ├── admin-manage-shop (create shop + owner Auth user + defaults + audit log)
         │     ├── admin-reset-owner-password (initiate reset / temporary password + audit log)
         │     └── cleanup-expired-documents (cron-invoked retention enforcement)
         └── pg_cron + pg_net (Scheduled hourly/daily invocation of cleanup-expired-documents)
```

### Multi-Tenancy Principles
1. **Strict Tenant Keying**: Every shop-owned table (`shop_settings`, `shop_pricing`, `shop_machines`, `orders`, `order_items`, `order_documents`, `order_status_history`, `payments`, `notifications`) carries `shop_id` (UUID referencing `shops.id`).
2. **Database-Enforced Isolation**: RLS policies verify `auth.uid()` membership in `shop_members` for the target `shop_id`. No query relies solely on client-supplied filters.
3. **Shop Status Enforcement**: When `shops.status = 'suspended'`:
   - Public `/shop/[slug]` shows a clear unavailable notice and disables ordering.
   - Server/DB policies reject new `orders` inserts for non-active shops.
   - Historical orders/records are preserved (never deleted on suspension).
   - Shop owner dashboard displays suspension banner and blocks restricted operations.
4. **No Service Role in Frontend**: `SUPABASE_SERVICE_ROLE_KEY` is only used inside Supabase Edge Functions or protected server-only backend contexts, never exposed in `NEXT_PUBLIC_*` variables or client bundles.

---

## 5. Database Schema Design (`supabase/migrations/`)

All tables use `uuid` primary keys (`gen_random_uuid()`), `timestamptz` timestamps, foreign key constraints, and targeted indexes.

### Core Tables

1. **`profiles`**
   - `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
   - `full_name text NOT NULL`, `email text`, `phone_number text`, `role text NOT NULL CHECK (role IN ('super_admin', 'shop_owner', 'shop_staff', 'customer')) DEFAULT 'customer'`
   - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
   - *Security*: Users cannot update their own `role` column (enforced via RLS/trigger).

2. **`shops`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `shop_code text UNIQUE NOT NULL` (human-readable unique shop identifier, e.g., `SHP-0001`)
   - `name text NOT NULL`, `slug text UNIQUE NOT NULL`
   - `description text`, `address text NOT NULL`, `city text NOT NULL`, `state text NOT NULL`, `pincode text NOT NULL`
   - `contact_number text NOT NULL`, `operating_hours text NOT NULL DEFAULT 'Mon–Sat · 9:00 AM – 8:30 PM'`
   - `logo_url text`, `status text NOT NULL CHECK (status IN ('active', 'suspended', 'deleted')) DEFAULT 'active'`
   - `created_by uuid REFERENCES profiles(id)`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`

3. **`shop_members`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE`
   - `user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
   - `role text NOT NULL CHECK (role IN ('owner', 'staff')) DEFAULT 'owner'`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `UNIQUE (shop_id, user_id)`

4. **`shop_settings`**
   - `shop_id uuid PRIMARY KEY REFERENCES shops(id) ON DELETE CASCADE`
   - `accepting_orders boolean NOT NULL DEFAULT true`
   - `staple_supported boolean NOT NULL DEFAULT true`
   - `retention_days smallint NOT NULL CHECK (retention_days IN (0, 1, 3, 5, 7)) DEFAULT 7`
   - `immediate_deletion boolean NOT NULL DEFAULT false`
   - `notification_preferences jsonb NOT NULL DEFAULT '{"in_app": true, "sms": false, "whatsapp": false}'::jsonb`
   - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`

5. **`shop_pricing`**
   - `shop_id uuid PRIMARY KEY REFERENCES shops(id) ON DELETE CASCADE`
   - `bw_single numeric(10,2) NOT NULL DEFAULT 1.50`
   - `bw_double numeric(10,2) NOT NULL DEFAULT 2.50`
   - `color_single numeric(10,2) NOT NULL DEFAULT 6.00`
   - `color_double numeric(10,2) NOT NULL DEFAULT 10.00`
   - `paper_a4 numeric(10,2) NOT NULL DEFAULT 0.00`
   - `paper_a3 numeric(10,2) NOT NULL DEFAULT 4.00`
   - `paper_legal numeric(10,2) NOT NULL DEFAULT 1.00`
   - `staple_per_copy numeric(10,2) NOT NULL DEFAULT 5.00`
   - `service_charge numeric(10,2) NOT NULL DEFAULT 2.00`
   - `additional_services jsonb NOT NULL DEFAULT '[]'::jsonb`
   - `updated_at timestamptz NOT NULL DEFAULT now()`

6. **`shop_machines`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE`
   - `name text NOT NULL`, `capabilities jsonb NOT NULL DEFAULT '{}'::jsonb`, `is_active boolean NOT NULL DEFAULT true`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `UNIQUE (shop_id, name)`

7. **`customers`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL`
   - `full_name text NOT NULL`
   - `phone_number text UNIQUE NOT NULL` (E.164 or normalized 10-digit Indian format)
   - `phone_verified boolean NOT NULL DEFAULT false`
   - `verified_at timestamptz`
   - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`

8. **`orders`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `order_number text UNIQUE NOT NULL` (e.g. `PF-1049`)
   - `shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE RESTRICT`
   - `customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT`
   - `customer_name text NOT NULL`, `customer_phone text NOT NULL`
   - `total_pages integer NOT NULL`, `copies integer NOT NULL`
   - `printing_type text NOT NULL CHECK (printing_type IN ('bw', 'color'))`
   - `printing_sides text NOT NULL CHECK (printing_sides IN ('single', 'double'))`
   - `paper_size text NOT NULL CHECK (paper_size IN ('a4', 'a3', 'legal'))`
   - `page_selection text NOT NULL CHECK (page_selection IN ('all', 'custom')) DEFAULT 'all'`
   - `page_range text DEFAULT ''`, `selected_pages integer NOT NULL`
   - `collate boolean NOT NULL DEFAULT false`, `staple boolean NOT NULL DEFAULT false`
   - `price_breakdown jsonb NOT NULL`
   - `estimated_amount numeric(10,2) NOT NULL`, `final_amount numeric(10,2)`
   - `status text NOT NULL CHECK (status IN ('new', 'accepted', 'printing', 'ready', 'completed', 'rejected', 'cancelled')) DEFAULT 'new'`
   - `payment_status text NOT NULL CHECK (payment_status IN ('unpaid', 'paid', 'refunded')) DEFAULT 'unpaid'`
   - `priority text NOT NULL CHECK (priority IN ('normal', 'urgent')) DEFAULT 'normal'`
   - `machine_id uuid REFERENCES shop_machines(id) ON DELETE SET NULL`, `machine_name text`
   - `rejection_reason text`
   - `created_at timestamptz NOT NULL DEFAULT now()`, `accepted_at timestamptz`, `completed_at timestamptz`, `rejected_at timestamptz`

9. **`order_items`**
   - Supports future multi-document orders and line-item breakdown (`id`, `order_id`, `shop_id`, `item_type`, `description`, `quantity`, `unit_price`, `total_price`, `metadata jsonb`, `created_at`).

10. **`order_documents`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
    - `shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE`
    - `storage_path text NOT NULL` (unpredictable path: `{shop_id}/{order_id}/{uuid}.{ext}`)
    - `original_filename text NOT NULL`, `file_size bigint NOT NULL`, `mime_type text NOT NULL`, `page_count integer NOT NULL`
    - `deletion_scheduled_at timestamptz`, `deleted_at timestamptz`, `deletion_status text NOT NULL DEFAULT 'active' CHECK (deletion_status IN ('active', 'scheduled', 'deleted', 'failed'))`
    - `created_at timestamptz NOT NULL DEFAULT now()`

11. **`customer_documents`** (Customer Document Vault)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE`
    - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
    - `storage_path text NOT NULL` (`{user_id}/{uuid}.{ext}`)
    - `original_filename text NOT NULL`, `file_size bigint NOT NULL`, `mime_type text NOT NULL`, `page_count integer NOT NULL`
    - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`

12. **`order_status_history`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
    - `shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE`
    - `from_status text`, `to_status text NOT NULL`, `changed_by uuid REFERENCES auth.users(id)`, `note text`, `created_at timestamptz NOT NULL DEFAULT now()`

13. **`payments`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
    - `shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE`
    - `amount numeric(10,2) NOT NULL`, `method text NOT NULL DEFAULT 'counter_cash'`, `status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'refunded'))`
    - `paid_at timestamptz`, `recorded_by uuid REFERENCES auth.users(id)`, `created_at timestamptz NOT NULL DEFAULT now()`

14. **`notifications`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `recipient_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE`
    - `shop_id uuid REFERENCES shops(id) ON DELETE CASCADE`
    - `order_id uuid REFERENCES orders(id) ON DELETE CASCADE`
    - `audience text NOT NULL CHECK (audience IN ('customer', 'shop_owner', 'admin'))`
    - `channel text NOT NULL CHECK (channel IN ('in_app', 'sms', 'whatsapp')) DEFAULT 'in_app'`
    - `title text NOT NULL`, `body text NOT NULL`, `read_at timestamptz`, `delivery_status text NOT NULL DEFAULT 'sent'`
    - `created_at timestamptz NOT NULL DEFAULT now()`

15. **`admin_audit_logs`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `actor_user_id uuid NOT NULL REFERENCES auth.users(id)`
    - `action text NOT NULL` (e.g., `shop.created`, `shop.suspended`, `shop.reactivated`, `shop.deleted`, `owner.created`, `owner.password_reset`, `shop.settings_updated`)
    - `target_type text NOT NULL`, `target_id uuid`, `details jsonb NOT NULL DEFAULT '{}'::jsonb`
    - `created_at timestamptz NOT NULL DEFAULT now()`

### Key Indexes
- `idx_shops_slug` on `shops(slug)` and `idx_shops_status` on `shops(status)`
- `idx_shop_members_user_id` on `shop_members(user_id)` and `idx_shop_members_shop_id` on `shop_members(shop_id)`
- `idx_orders_shop_status_created` on `orders(shop_id, status, created_at DESC)`
- `idx_orders_customer_created` on `orders(customer_id, created_at DESC)`
- `idx_orders_order_number` on `orders(order_number)`
- `idx_order_documents_retention` on `order_documents(deletion_status, deletion_scheduled_at) WHERE deleted_at IS NULL`
- `idx_customer_documents_user` on `customer_documents(user_id, created_at DESC)`
- `idx_notifications_recipient` on `notifications(recipient_user_id, read_at, created_at DESC)`

---

## 6. Authentication & Security Architecture

### 6.1 Three Auth Flows
1. **Super Admin (`/login` -> `/admin`)**:
   - Email + password via `supabase.auth.signInWithPassword`.
   - Verified via `profiles.role === 'super_admin'`.
   - **No public signup**: First Super Admin is provisioned via a documented secure SQL / CLI bootstrap script.
2. **Shop Owner / Staff (`/login` -> `/dashboard`)**:
   - Email + password via `supabase.auth.signInWithPassword`.
   - Accounts are provisioned exclusively by the Super Admin through a protected Edge Function (`admin-manage-shop`) using `SUPABASE_SERVICE_ROLE_KEY`.
   - Passwords are never stored in plaintext anywhere in application tables.
   - Server resolves `shop_members` for `auth.uid()` and scopes the entire dashboard to that shop.
3. **Customer (`/shop/[slug]`, `/track`, `/account`)**:
   - Mobile OTP verification via Supabase Phone Auth (`signInWithOtp({ phone })` + `verifyOtp({ phone, token, type: 'sms' })`).
   - Verified session links `auth.uid()` to `customers.user_id` and sets `phone_verified = true`.
   - Order submission validates an authenticated, phone-verified session server-side before creating an order.
   - **Development Mode Fallback**: When SMS provider credentials are not yet configured in Supabase, an explicit `NEXT_PUBLIC_ENABLE_DEV_OTP_NOTICE` flag surfaces clear setup guidance; production never simulates OTP verification.

### 6.2 Row Level Security (RLS)
- RLS enabled on **all** 15 tables.
- Security-definer helper functions (`public.is_super_admin()`, `public.is_shop_member(target_shop_id uuid)`) inspect `profiles` / `shop_members` safely without recursive policy loops.
- Public anonymous visitors can read **only** minimal active shop profile + pricing (`shops` where `status = 'active'`, `shop_pricing`, `shop_settings.accepting_orders`, `shop_settings.staple_supported`).
- Full RLS rules will be isolated in a dedicated migration and documented in `SUPABASE_SECURITY.md`.

---

## 7. File Storage & Automated Document Deletion

### 7.1 Private Storage Buckets
1. `order-documents` (**private**):
   - Path format: `{shop_id}/{order_id}/{random_uuid}.{ext}`
   - Allowed MIME types: `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `image/jpeg`, `image/png`. Max size: 50 MB.
   - Access: Upload by verified customer for their own order; read via short-lived signed URLs (e.g., 5 minutes) generated only for authorized `shop_members` of `shop_id` while `deleted_at IS NULL`.
2. `customer-vault` (**private**):
   - Path format: `{auth_user_id}/{random_uuid}.{ext}`
   - Access: Strictly `auth.uid()` owner only. Shopkeepers and other customers have zero access.
3. `shop-assets` (**public-read for active shop logos, admin/owner write**):
   - Path format: `{shop_id}/logo.{ext}`

### 7.2 Automated Document Retention Rules
Retention timer begins upon terminal order transition, never on upload:
- **Completed Order**: `deletion_scheduled_at = completed_at + (retention_days * interval '1 day')`. If `immediate_deletion = true` (`retention_days = 0`), schedule immediately and purge in the completion transaction / immediate Edge invocation.
- **Rejected / Cancelled Order**: Schedule deletion within a short safety window (e.g. 24 hours, or immediate if `retention_days = 0`).
- **Abandoned / Incomplete Uploads**: Purge orphaned `order-documents` files with no linked order after 24 hours.
- **Execution**: Supabase Cron (`pg_cron`) invokes protected Edge Function `cleanup-expired-documents` periodically to delete expired files from `order-documents` storage and mark `order_documents.deleted_at = now()`, `deletion_status = 'deleted'`.
- **Vault Isolation**: `cleanup-expired-documents` operates **strictly** on `order-documents` and `order_documents` table — it never touches `customer-vault` or `customer_documents`.

---

## 8. Required Environment Variables

> **Note**: Because this codebase uses **Next.js App Router** (not Vite), browser-exposed public keys use the `NEXT_PUBLIC_` prefix rather than `VITE_`. Never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_` or `VITE_`.

| Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Browser + Server) | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Browser + Server) | Supabase Anonymous/Publishable Key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server / Edge Functions Only | Privileged admin operations (shop owner creation, password resets, cron cleanup) |
| `SUPABASE_PROJECT_URL` | Server / CLI / Edge Functions | Supabase Project URL for backend scripts/functions |
| `SUPABASE_DB_URL` | Server / CLI Only | Direct Postgres connection string for migrations |
| `CRON_SECRET` | Edge Functions / Cron | Shared bearer secret protecting scheduled cleanup endpoint |
| `SMS_PROVIDER` | Supabase Auth / Edge | Configured SMS provider identifier (e.g., `twilio`, `msg91`) |
| `SMS_API_KEY` | Supabase Auth / Edge | SMS provider secret key |

---

## 9. Implementation Plan (Phases 2–9)

1. **Phase 2 — Design & Color System Refinement**
   - Update `app/globals.css` with muted navy primary, soft slate blue secondary, off-white background (`#f6f7f9`), crisp white cards, dark charcoal text, and semantic status tokens.
   - Update `components/status-badge.tsx` (Amber = pending/`new`, Muted Blue = processing/`accepted`/`printing`, Green = `ready`/`completed`, Red = `rejected`).
   - Enhance `components/dashboard/dashboard-shell.tsx` sidebar distinction and active nav highlight.

2. **Phase 3 — Database Foundation & Storage Migrations**
   - Install `@supabase/supabase-js` and `@supabase/ssr`.
   - Create `lib/supabase/` (`client.ts`, `server.ts`, `admin.ts`, `middleware.ts`).
   - Create ordered migrations in `supabase/migrations/`:
     - `0001_initial_schema.sql` (15 tables, constraints, triggers, indexes)
     - `0002_rls_policies.sql` (RLS enablement, helper functions, tenant/role policies)
     - `0003_storage_buckets.sql` (private buckets & storage RLS policies)
     - `0004_retention_and_cron.sql` (deletion scheduling triggers & cron setup)
   - Write `SUPABASE_SECURITY.md`.

3. **Phase 4 — Authentication & Role-Based Route Protection**
   - Implement Next.js `middleware.ts` (`proxy.ts`) for session refresh and `/admin`, `/dashboard`, `/owner`, `/account` protection.
   - Upgrade `components/auth/login-form.tsx` with real Supabase Auth login, error handling, and role-based redirect (`/admin` vs `/dashboard`).
   - Add customer Phone OTP verification component for ordering and account access.

4. **Phase 5 — Multi-Tenant Super Admin Panel (`/admin`)**
   - Build `/admin` layout & pages: Overview, Manage Shops, Add New Shop, Manage Shop Owners, Shop Status (suspend/reactivate/safe delete), Platform Analytics, Settings & Audit Logs.
   - Build protected Edge Functions (`admin-manage-shop`, `admin-reset-owner-password`) and Next.js API proxies.

5. **Phase 6 — Shop Owner Dashboard (`/dashboard` + `/owner` alias)**
   - Replace mock `StoreProvider` usage in dashboard components with live Supabase queries, mutations, and realtime order updates scoped to the owner's `shop_id`.
   - Wire real signed-URL document preview (`DocumentPreviewDialog`), machine assignment from `shop_machines`, pricing updates, QR generation for the shop's dynamic slug, and privacy/retention settings.

6. **Phase 7 — Customer Interface (`/shop/[slug]`, `/track`, `/account`)**
   - Load dynamic active shop & pricing by `slug`; block suspended shops.
   - Integrate Phone OTP verification before order submission.
   - Implement real PDF/image page counting, private `order-documents` upload, server-validated order creation, real order tracking, and Supabase-backed Customer Document Vault (`customer-vault`).

7. **Phase 8 — Automation, Notifications & Security Hardening**
   - Implement `cleanup-expired-documents` Edge Function and status-transition retention scheduling.
   - Implement in-app `notifications` (with modular SMS/WhatsApp provider adapter interface).
   - Remove `ignoreBuildErrors: true` once all TypeScript types pass cleanly.

8. **Phase 9 — Verification & End-to-End Testing**
   - Create `.env.example` and `README.md` with complete Supabase, OTP, Admin bootstrap, and deployment instructions.
   - Execute full multi-tenant isolation, order lifecycle, retention, vault isolation, and suspended-shop test matrix.
