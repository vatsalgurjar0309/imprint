-- PrintFlow Migration 0004: Automated Document Retention & Cleanup Helpers
-- Schedules automatic deletion for temporary order_documents ONLY.
-- NEVER touches customer_documents or the customer-vault bucket.

-- Schedule deletion when an order transitions to completed, rejected, or cancelled
CREATE OR REPLACE FUNCTION public.schedule_order_document_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_retention_days smallint := 7;
  v_immediate boolean := false;
  v_schedule_at timestamptz;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status IN ('completed', 'rejected', 'cancelled') THEN
    SELECT ss.retention_days, ss.immediate_deletion
    INTO v_retention_days, v_immediate
    FROM public.shop_settings ss
    WHERE ss.shop_id = NEW.shop_id;

    v_retention_days := COALESCE(v_retention_days, 7);
    v_immediate := COALESCE(v_immediate, false);

    IF NEW.status = 'completed' THEN
      IF v_immediate OR v_retention_days = 0 THEN
        v_schedule_at := now();
      ELSE
        v_schedule_at := COALESCE(NEW.completed_at, now()) + make_interval(days => v_retention_days);
      END IF;
    ELSE
      -- Rejected or cancelled orders: retain briefly (24h) for dispute visibility unless immediate deletion is enabled
      IF v_immediate OR v_retention_days = 0 THEN
        v_schedule_at := now();
      ELSE
        v_schedule_at := now() + interval '24 hours';
      END IF;
    END IF;

    UPDATE public.order_documents
    SET
      deletion_scheduled_at = v_schedule_at,
      deletion_status = 'scheduled'
    WHERE order_id = NEW.id
      AND deleted_at IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_schedule_document_deletion ON public.orders;
CREATE TRIGGER trg_orders_schedule_document_deletion
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.schedule_order_document_deletion();

-- Fetch due order documents for Edge Function / Cron cleanup
CREATE OR REPLACE FUNCTION public.get_expired_order_documents(batch_limit integer DEFAULT 100)
RETURNS TABLE (
  id uuid,
  order_id uuid,
  shop_id uuid,
  storage_path text,
  deletion_scheduled_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    od.id,
    od.order_id,
    od.shop_id,
    od.storage_path,
    od.deletion_scheduled_at
  FROM public.order_documents od
  WHERE od.deleted_at IS NULL
    AND od.deletion_status IN ('active', 'scheduled', 'failed')
    AND od.deletion_scheduled_at IS NOT NULL
    AND od.deletion_scheduled_at <= now()
  ORDER BY od.deletion_scheduled_at ASC
  LIMIT batch_limit;
$$;

-- Restrict RPC execution to service_role only
REVOKE ALL ON FUNCTION public.get_expired_order_documents(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_expired_order_documents(integer) TO service_role;
