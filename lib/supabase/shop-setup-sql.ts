/**
 * Single idempotent SQL setup script to paste into each new shop's dedicated
 * Supabase SQL Editor. Creates all per-shop operational tables, indexes,
 * strict RLS policies, private `order-documents` bucket, and `get_shop_storage_stats()`.
 */
export const SHOP_SUPABASE_SETUP_SQL = `-- =====================================================================
-- imprint — Dedicated Shop Supabase Setup Script (Run once per new shop)
-- Creates per-shop tables, indexes, RLS, private storage bucket, & stats RPC.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Customers who ordered at this shop
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE,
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

-- 2. Orders placed at this shop
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text UNIQUE NOT NULL,
  shop_id uuid NOT NULL,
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
  machine_id uuid,
  machine_name text,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  completed_at timestamptz,
  rejected_at timestamptz
);

-- 3. Order line items
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL,
  item_type text NOT NULL DEFAULT 'print_job',
  description text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  total_price numeric(10,2) NOT NULL CHECK (total_price >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Order uploaded documents (temporary files subject to retention & 2-step purge)
CREATE TABLE IF NOT EXISTS public.order_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL,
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

-- 5. Status audit trail
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Payments
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL,
  amount numeric(10,2) NOT NULL CHECK (amount >= 0),
  method text NOT NULL DEFAULT 'counter',
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'refunded')),
  paid_at timestamptz,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid,
  shop_id uuid,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('customer', 'shop_owner', 'admin')),
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'sms', 'whatsapp')),
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  delivery_status text NOT NULL DEFAULT 'sent' CHECK (delivery_status IN ('queued', 'sent', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_orders_shop_created ON public.orders(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON public.orders(customer_phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_order_docs_order ON public.order_documents(order_id);
CREATE INDEX IF NOT EXISTS idx_order_docs_cleanup ON public.order_documents(deletion_scheduled_at) WHERE deleted_at IS NULL;

-- Strict RLS (all reads/writes go via imprint server using service_role)
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Private Storage bucket for customer print files (up to 100 MB per file)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'order-documents',
  'order-documents',
  false,
  104857600,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 104857600;

-- Accurate storage & database usage RPC for the Admin & Shop Owner meters
CREATE OR REPLACE FUNCTION public.get_shop_storage_stats()
RETURNS TABLE (
  db_bytes bigint,
  storage_bytes bigint,
  file_count bigint,
  order_count bigint,
  customer_count bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, storage
AS $$
  SELECT
    COALESCE((
      SELECT sum(pg_total_relation_size(c.oid))
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 't')
    ), 0)::bigint AS db_bytes,
    COALESCE((
      SELECT sum(COALESCE((o.metadata->>'size')::bigint, 0))
      FROM storage.objects o
      WHERE o.bucket_id = 'order-documents'
    ), 0)::bigint AS storage_bytes,
    COALESCE((
      SELECT count(*)
      FROM storage.objects o
      WHERE o.bucket_id = 'order-documents'
    ), 0)::bigint AS file_count,
    (SELECT count(*) FROM public.orders)::bigint AS order_count,
    (SELECT count(*) FROM public.customers)::bigint AS customer_count;
$$;

REVOKE ALL ON FUNCTION public.get_shop_storage_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shop_storage_stats() TO service_role;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE
  public.customers,
  public.orders,
  public.order_items,
  public.order_documents,
  public.order_status_history,
  public.payments,
  public.notifications
TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

NOTIFY pgrst, 'reload schema';
`
