-- PrintFlow Migration 0002: Row Level Security (RLS) & Authorization Helpers
-- Enforces strict multi-tenant shop isolation, customer document privacy,
-- and super-admin privilege boundaries.

-- Security-definer helper functions (bypass RLS safely to prevent recursion)
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_shop_member(target_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shop_members sm
    JOIN public.shops s ON s.id = sm.shop_id
    WHERE sm.shop_id = target_shop_id
      AND sm.user_id = auth.uid()
      AND s.status <> 'deleted'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_shop_owner(target_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shop_members sm
    JOIN public.shops s ON s.id = sm.shop_id
    WHERE sm.shop_id = target_shop_id
      AND sm.user_id = auth.uid()
      AND sm.role = 'owner'
      AND s.status <> 'deleted'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_customer_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.customers
  WHERE user_id = auth.uid()
  LIMIT 1;
$$;

-- Prevent ordinary users from elevating their own role on profiles
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF auth.role() <> 'service_role' AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Insufficient privileges to modify profile role';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- Enable RLS on all 15 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. profiles
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_super_admin());

CREATE POLICY "Users can update own profile details"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_super_admin())
  WITH CHECK (id = auth.uid() OR public.is_super_admin());

-- 2. shops
CREATE POLICY "Public can view active shops for ordering"
  ON public.shops FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

CREATE POLICY "Authorized members and admins can view assigned shops"
  ON public.shops FOR SELECT
  TO authenticated
  USING (public.is_super_admin() OR public.is_shop_member(id));

CREATE POLICY "Only super admins can create shops"
  ON public.shops FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Shop owners and super admins can update shops"
  ON public.shops FOR UPDATE
  TO authenticated
  USING (public.is_super_admin() OR public.is_shop_owner(id))
  WITH CHECK (public.is_super_admin() OR public.is_shop_owner(id));

CREATE POLICY "Only super admins can delete shops"
  ON public.shops FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- 3. shop_members
CREATE POLICY "Members can view own shop memberships"
  ON public.shop_members FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR public.is_shop_owner(shop_id)
  );

CREATE POLICY "Only super admins can manage shop memberships"
  ON public.shop_members FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 4. shop_settings
CREATE POLICY "Public can read operational flags of active shops"
  ON public.shop_settings FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.status = 'active'
    )
    OR public.is_shop_member(shop_id)
    OR public.is_super_admin()
  );

CREATE POLICY "Shop owners and super admins can update shop settings"
  ON public.shop_settings FOR UPDATE
  TO authenticated
  USING (public.is_shop_owner(shop_id) OR public.is_super_admin())
  WITH CHECK (public.is_shop_owner(shop_id) OR public.is_super_admin());

-- 5. shop_pricing
CREATE POLICY "Public can read pricing of active shops"
  ON public.shop_pricing FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.status = 'active'
    )
    OR public.is_shop_member(shop_id)
    OR public.is_super_admin()
  );

CREATE POLICY "Shop owners and super admins can update shop pricing"
  ON public.shop_pricing FOR UPDATE
  TO authenticated
  USING (public.is_shop_owner(shop_id) OR public.is_super_admin())
  WITH CHECK (public.is_shop_owner(shop_id) OR public.is_super_admin());

-- 6. shop_machines
CREATE POLICY "Shop members can view own shop machines"
  ON public.shop_machines FOR SELECT
  TO authenticated
  USING (public.is_shop_member(shop_id) OR public.is_super_admin());

CREATE POLICY "Shop owners can manage own shop machines"
  ON public.shop_machines FOR ALL
  TO authenticated
  USING (public.is_shop_owner(shop_id) OR public.is_super_admin())
  WITH CHECK (public.is_shop_owner(shop_id) OR public.is_super_admin());

-- 7. customers
CREATE POLICY "Customers can view and update own record"
  ON public.customers FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.customer_id = customers.id
        AND public.is_shop_member(o.shop_id)
    )
  );

CREATE POLICY "Verified customers can insert own customer record"
  ON public.customers FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "Customers can update own record"
  ON public.customers FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_super_admin());

-- 8. orders
CREATE POLICY "Customers and authorized shops can view orders"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    customer_id = public.current_customer_id()
    OR public.is_shop_member(shop_id)
    OR public.is_super_admin()
  );

CREATE POLICY "Phone-verified customers can submit orders to active accepting shops"
  ON public.orders FOR INSERT
  TO authenticated
  WITH CHECK (
    customer_id = public.current_customer_id()
    AND EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id
        AND c.user_id = auth.uid()
        AND c.phone_verified = true
    )
    AND EXISTS (
      SELECT 1
      FROM public.shops s
      JOIN public.shop_settings ss ON ss.shop_id = s.id
      WHERE s.id = shop_id
        AND s.status = 'active'
        AND ss.accepting_orders = true
    )
  );

CREATE POLICY "Authorized shop members can update own shop orders"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (
    public.is_shop_member(shop_id)
    AND EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.status = 'active'
    )
  )
  WITH CHECK (public.is_shop_member(shop_id));

-- 9. order_items
CREATE POLICY "Customers and authorized shops can view order items"
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    public.is_shop_member(shop_id)
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

CREATE POLICY "Phone-verified customers can insert order items for own orders"
  ON public.order_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND o.shop_id = order_items.shop_id
        AND o.customer_id = public.current_customer_id()
    )
  );

-- 10. order_documents
CREATE POLICY "Customers and authorized shops can view active order documents"
  ON public.order_documents FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR (
      public.is_shop_member(shop_id)
      AND deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

CREATE POLICY "Customers can attach documents to own orders"
  ON public.order_documents FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND o.shop_id = order_documents.shop_id
        AND o.customer_id = public.current_customer_id()
    )
  );

-- 11. customer_documents (Customer Vault - strict customer-only access)
CREATE POLICY "Customers have exclusive access to own vault documents"
  ON public.customer_documents FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND customer_id = public.current_customer_id());

-- 12. order_status_history
CREATE POLICY "Customers and authorized shops can view order status history"
  ON public.order_status_history FOR SELECT
  TO authenticated
  USING (
    public.is_shop_member(shop_id)
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

CREATE POLICY "Authorized shop members or order owners can append status history"
  ON public.order_status_history FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_shop_member(shop_id)
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

-- 13. payments
CREATE POLICY "Customers and authorized shops can view payments"
  ON public.payments FOR SELECT
  TO authenticated
  USING (
    public.is_shop_member(shop_id)
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

CREATE POLICY "Authorized shop members can manage own shop payments"
  ON public.payments FOR ALL
  TO authenticated
  USING (public.is_shop_member(shop_id) OR public.is_super_admin())
  WITH CHECK (public.is_shop_member(shop_id) OR public.is_super_admin());

-- 14. notifications
CREATE POLICY "Recipients and authorized shop members can view notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (
    recipient_user_id = auth.uid()
    OR (audience = 'shop_owner' AND shop_id IS NOT NULL AND public.is_shop_member(shop_id))
    OR (audience = 'admin' AND public.is_super_admin())
  );

CREATE POLICY "Recipients can mark own notifications read"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (
    recipient_user_id = auth.uid()
    OR (audience = 'shop_owner' AND shop_id IS NOT NULL AND public.is_shop_member(shop_id))
  )
  WITH CHECK (
    recipient_user_id = auth.uid()
    OR (audience = 'shop_owner' AND shop_id IS NOT NULL AND public.is_shop_member(shop_id))
  );

-- 15. admin_audit_logs
CREATE POLICY "Only super admins can view audit logs"
  ON public.admin_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

CREATE POLICY "Only super admins can insert audit logs"
  ON public.admin_audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin() AND actor_user_id = auth.uid());
