-- PrintFlow Migration 0005: Allow customer_documents.user_id to be nullable
-- Supports customers signed in via mobile session before SMS Auth user linkage.

ALTER TABLE public.customer_documents
  ALTER COLUMN user_id DROP NOT NULL;

DROP POLICY IF EXISTS "Customers have exclusive access to own vault documents" ON public.customer_documents;
CREATE POLICY "Customers have exclusive access to own vault documents"
  ON public.customer_documents FOR ALL
  TO authenticated
  USING (user_id IS NOT NULL AND user_id = auth.uid())
  WITH CHECK (
    user_id IS NOT NULL
    AND user_id = auth.uid()
    AND customer_id = public.current_customer_id()
  );
