-- PrintFlow Migration 0001: Core Multi-Tenant SaaS Schema
-- Creates all 15 tables, constraints, sequences, indexes, and integrity triggers.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Human-readable sequential codes for shops and orders
CREATE SEQUENCE IF NOT EXISTS public.shop_code_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START WITH 1049 INCREMENT BY 1;

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. profiles (linked 1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text,
  phone_number text,
  role text NOT NULL DEFAULT 'customer'
    CHECK (role IN ('super_admin', 'shop_owner', 'shop_staff', 'customer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. shops (tenant root entity)
CREATE TABLE IF NOT EXISTS public.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_code text UNIQUE NOT NULL DEFAULT ('SHP-' || lpad(nextval('public.shop_code_seq')::text, 4, '0')),
  name text NOT NULL,
  slug text UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  address text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  pincode text NOT NULL,
  contact_number text NOT NULL,
  operating_hours text NOT NULL DEFAULT 'Mon–Sat · 9:00 AM – 8:30 PM',
  logo_url text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'deleted')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_shops_updated_at ON public.shops;
CREATE TRIGGER trg_shops_updated_at
  BEFORE UPDATE ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. shop_members (authorizes owners/staff for a specific shop)
CREATE TABLE IF NOT EXISTS public.shop_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, user_id)
);

-- 4. shop_settings (per-shop operational & retention preferences)
CREATE TABLE IF NOT EXISTS public.shop_settings (
  shop_id uuid PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  accepting_orders boolean NOT NULL DEFAULT true,
  staple_supported boolean NOT NULL DEFAULT true,
  retention_days smallint NOT NULL DEFAULT 7 CHECK (retention_days IN (0, 1, 3, 5, 7)),
  immediate_deletion boolean NOT NULL DEFAULT false,
  notification_preferences jsonb NOT NULL DEFAULT '{"in_app": true, "sms": false, "whatsapp": false}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_shop_settings_updated_at ON public.shop_settings;
CREATE TRIGGER trg_shop_settings_updated_at
  BEFORE UPDATE ON public.shop_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. shop_pricing (per-shop rates in INR)
CREATE TABLE IF NOT EXISTS public.shop_pricing (
  shop_id uuid PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  bw_single numeric(10,2) NOT NULL DEFAULT 1.50 CHECK (bw_single >= 0),
  bw_double numeric(10,2) NOT NULL DEFAULT 2.50 CHECK (bw_double >= 0),
  color_single numeric(10,2) NOT NULL DEFAULT 6.00 CHECK (color_single >= 0),
  color_double numeric(10,2) NOT NULL DEFAULT 10.00 CHECK (color_double >= 0),
  paper_a4 numeric(10,2) NOT NULL DEFAULT 0.00 CHECK (paper_a4 >= 0),
  paper_a3 numeric(10,2) NOT NULL DEFAULT 4.00 CHECK (paper_a3 >= 0),
  paper_legal numeric(10,2) NOT NULL DEFAULT 1.00 CHECK (paper_legal >= 0),
  staple_per_copy numeric(10,2) NOT NULL DEFAULT 5.00 CHECK (staple_per_copy >= 0),
  service_charge numeric(10,2) NOT NULL DEFAULT 2.00 CHECK (service_charge >= 0),
  additional_services jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_shop_pricing_updated_at ON public.shop_pricing;
CREATE TRIGGER trg_shop_pricing_updated_at
  BEFORE UPDATE ON public.shop_pricing
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. shop_machines (per-shop printer/copier queue targets)
CREATE TABLE IF NOT EXISTS public.shop_machines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL,
  capabilities jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, name)
);

-- 7. customers (verified mobile customers, optional link to auth.users)
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  phone_number text UNIQUE NOT NULL,
  phone_verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 8. orders (strictly scoped to shop_id and customer_id)
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text UNIQUE NOT NULL DEFAULT ('PF-' || nextval('public.order_number_seq')::text),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  total_pages integer NOT NULL CHECK (total_pages > 0),
  copies integer NOT NULL CHECK (copies >= 1 AND copies <= 500),
  printing_type text NOT NULL CHECK (printing_type IN ('bw', 'color')),
  printing_sides text NOT NULL CHECK (printing_sides IN ('single', 'double')),
  paper_size text NOT NULL CHECK (paper_size IN ('a4', 'a3', 'legal')),
  page_selection text NOT NULL DEFAULT 'all' CHECK (page_selection IN ('all', 'custom')),
  page_range text NOT NULL DEFAULT '',
  selected_pages integer NOT NULL CHECK (selected_pages > 0),
  collate_pages boolean NOT NULL DEFAULT false,
  staple boolean NOT NULL DEFAULT false,
  price_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  estimated_amount numeric(10,2) NOT NULL CHECK (estimated_amount >= 0),
  final_amount numeric(10,2) CHECK (final_amount IS NULL OR final_amount >= 0),
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'accepted', 'printing', 'ready', 'completed', 'rejected', 'cancelled')),
  payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('normal', 'urgent')),
  machine_id uuid REFERENCES public.shop_machines(id) ON DELETE SET NULL,
  machine_name text,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  completed_at timestamptz,
  rejected_at timestamptz
);

-- 9. order_items (extensible line items per order)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  item_type text NOT NULL DEFAULT 'print_job',
  description text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  total_price numeric(10,2) NOT NULL CHECK (total_price >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. order_documents (temporary shop-accessible files subject to retention)
CREATE TABLE IF NOT EXISTS public.order_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  original_filename text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size > 0),
  mime_type text NOT NULL,
  page_count integer NOT NULL CHECK (page_count > 0),
  deletion_scheduled_at timestamptz,
  deleted_at timestamptz,
  deletion_status text NOT NULL DEFAULT 'active'
    CHECK (deletion_status IN ('active', 'scheduled', 'deleted', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. customer_documents (Customer Document Vault - isolated from shop retention)
CREATE TABLE IF NOT EXISTS public.customer_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  original_filename text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size > 0),
  mime_type text NOT NULL,
  page_count integer NOT NULL CHECK (page_count > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_customer_documents_updated_at ON public.customer_documents;
CREATE TRIGGER trg_customer_documents_updated_at
  BEFORE UPDATE ON public.customer_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 12. order_status_history (audit trail for order transitions)
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 13. payments (payment tracking per order)
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL CHECK (amount >= 0),
  method text NOT NULL DEFAULT 'counter',
  status text NOT NULL DEFAULT 'unpaid'
    CHECK (status IN ('unpaid', 'paid', 'refunded')),
  paid_at timestamptz,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. notifications (in-app + extensible SMS/WhatsApp delivery log)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  shop_id uuid REFERENCES public.shops(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('customer', 'shop_owner', 'admin')),
  channel text NOT NULL DEFAULT 'in_app'
    CHECK (channel IN ('in_app', 'sms', 'whatsapp')),
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  delivery_status text NOT NULL DEFAULT 'sent'
    CHECK (delivery_status IN ('queued', 'sent', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 15. admin_audit_logs (immutable platform administration trail)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for multi-tenant queries & retention scanning
CREATE INDEX IF NOT EXISTS idx_shops_slug ON public.shops(slug);
CREATE INDEX IF NOT EXISTS idx_shops_status ON public.shops(status);
CREATE INDEX IF NOT EXISTS idx_shop_members_user_id ON public.shop_members(user_id);
CREATE INDEX IF NOT EXISTS idx_shop_members_shop_id ON public.shop_members(shop_id);
CREATE INDEX IF NOT EXISTS idx_shop_machines_shop_id ON public.shop_machines(shop_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone_number);
CREATE INDEX IF NOT EXISTS idx_customers_user_id ON public.customers(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_shop_id ON public.orders(shop_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_shop_status_created ON public.orders(shop_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_order_number ON public.orders(order_number);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_documents_order_id ON public.order_documents(order_id);
CREATE INDEX IF NOT EXISTS idx_order_documents_shop_id ON public.order_documents(shop_id);
CREATE INDEX IF NOT EXISTS idx_order_documents_retention
  ON public.order_documents(deletion_status, deletion_scheduled_at)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_customer_documents_user_id ON public.customer_documents(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_documents_customer_id ON public.customer_documents(customer_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id ON public.order_status_history(order_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_shop_id ON public.payments(shop_id);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_user_id, read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_shop_id ON public.notifications(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs(created_at DESC);

-- Auto-initialize shop defaults whenever a shop is created
CREATE OR REPLACE FUNCTION public.initialize_shop_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.shop_settings (shop_id)
  VALUES (NEW.id)
  ON CONFLICT (shop_id) DO NOTHING;

  INSERT INTO public.shop_pricing (shop_id)
  VALUES (NEW.id)
  ON CONFLICT (shop_id) DO NOTHING;

  INSERT INTO public.shop_machines (shop_id, name)
  VALUES
    (NEW.id, 'M1'),
    (NEW.id, 'M2'),
    (NEW.id, 'M3')
  ON CONFLICT (shop_id, name) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_shops_initialize_defaults ON public.shops;
CREATE TRIGGER trg_shops_initialize_defaults
  AFTER INSERT ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.initialize_shop_defaults();

-- Auto-create profile row for new auth.users (always defaults to 'customer')
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone_number, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    NEW.email,
    NEW.phone,
    'customer'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = COALESCE(EXCLUDED.email, public.profiles.email),
    phone_number = COALESCE(EXCLUDED.phone_number, public.profiles.phone_number);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();
