-- PrintFlow Migration 0007: Per-Shop Dedicated Supabase Support, Upload Limits & Order Routing Index
-- Runs on the Central Admin Supabase database.

-- 1. Extend shop_settings with owner-configurable upload limits and admin-configured storage quota
ALTER TABLE public.shop_settings
  ADD COLUMN IF NOT EXISTS max_file_size_mb integer NOT NULL DEFAULT 50 CHECK (max_file_size_mb >= 5 AND max_file_size_mb <= 100),
  ADD COLUMN IF NOT EXISTS max_files_per_order integer NOT NULL DEFAULT 10 CHECK (max_files_per_order >= 1 AND max_files_per_order <= 25),
  ADD COLUMN IF NOT EXISTS storage_quota_mb integer NOT NULL DEFAULT 1024 CHECK (storage_quota_mb >= 100 AND storage_quota_mb <= 1048576);

-- 2. Encrypted per-shop dedicated Supabase connection config (Super Admin & service_role ONLY)
CREATE TABLE IF NOT EXISTS public.shop_databases (
  shop_id uuid PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  supabase_url text NOT NULL,
  publishable_key text NOT NULL DEFAULT '',
  service_role_key_enc text NOT NULL,
  key_last4 text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  last_verified_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_shop_databases_updated_at ON public.shop_databases;
CREATE TRIGGER trg_shop_databases_updated_at
  BEFORE UPDATE ON public.shop_databases
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.shop_databases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only super admins can manage shop database connections" ON public.shop_databases;
CREATE POLICY "Only super admins can manage shop database connections"
  ON public.shop_databases FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 3. Lightweight central routing & summary index across dedicated shop databases
CREATE TABLE IF NOT EXISTS public.order_routing_index (
  order_number text PRIMARY KEY,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_phone text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  estimated_amount numeric(10,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_routing_phone ON public.order_routing_index(customer_phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_routing_shop ON public.order_routing_index(shop_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_order_routing_index_updated_at ON public.order_routing_index;
CREATE TRIGGER trg_order_routing_index_updated_at
  BEFORE UPDATE ON public.order_routing_index
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.order_routing_index ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admins and shop members can view order routing index" ON public.order_routing_index;
CREATE POLICY "Super admins and shop members can view order routing index"
  ON public.order_routing_index FOR SELECT
  TO authenticated
  USING (public.is_super_admin() OR public.is_shop_member(shop_id));

-- 4. Globally unique human-readable order numbers allocated centrally across all shop DBs
CREATE OR REPLACE FUNCTION public.next_order_number()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 'PF-' || nextval('public.order_number_seq')::text;
$$;

REVOKE ALL ON FUNCTION public.next_order_number() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_order_number() TO service_role;

-- Backfill existing central orders into order_routing_index (idempotent)
INSERT INTO public.order_routing_index (order_number, shop_id, customer_phone, status, estimated_amount, created_at)
SELECT o.order_number, o.shop_id, o.customer_phone, o.status, COALESCE(o.final_amount, o.estimated_amount), o.created_at
FROM public.orders o
ON CONFLICT (order_number) DO NOTHING;
