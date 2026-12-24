-- PrintFlow Migration 0003: Supabase Storage Buckets & Storage RLS Policies
-- Creates private buckets for order-documents and customer-vault, plus shop-assets.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'order-documents',
    'order-documents',
    false,
    52428800, -- 50 MB
    ARRAY[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png'
    ]
  ),
  (
    'customer-vault',
    'customer-vault',
    false,
    52428800, -- 50 MB
    ARRAY[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png'
    ]
  ),
  (
    'shop-assets',
    'shop-assets',
    true,
    5242880, -- 5 MB
    ARRAY[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/svg+xml'
    ]
  )
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage paths:
-- 1. order-documents: {shop_id}/{customer_auth_uid}/{random_uuid}.{ext}
--    Only verified customers can upload to their own folder under an active shop.
--    Shop members can read only within their shop_id folder while not deleted.

DROP POLICY IF EXISTS "Verified customers can upload temporary order documents" ON storage.objects;
CREATE POLICY "Verified customers can upload temporary order documents"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'order-documents'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.shops s
      JOIN public.customers c ON c.user_id = auth.uid()
      WHERE s.id::text = (storage.foldername(name))[1]
        AND s.status = 'active'
        AND c.phone_verified = true
    )
  );

DROP POLICY IF EXISTS "Customers and authorized shop members can read active order documents" ON storage.objects;
CREATE POLICY "Customers and authorized shop members can read active order documents"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'order-documents'
    AND (
      (storage.foldername(name))[2] = auth.uid()::text
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.is_shop_member(((storage.foldername(name))[1])::uuid)
        AND EXISTS (
          SELECT 1
          FROM public.order_documents od
          WHERE od.storage_path = name
            AND od.deleted_at IS NULL
        )
      )
      OR public.is_super_admin()
    )
  );

DROP POLICY IF EXISTS "Customers can remove own unsubmitted order documents" ON storage.objects;
CREATE POLICY "Customers can remove own unsubmitted order documents"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'order-documents'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

-- 2. customer-vault: {customer_auth_uid}/{random_uuid}.{ext}
--    Strictly isolated to the owning customer. Shopkeepers have zero access.

DROP POLICY IF EXISTS "Customers manage only their own vault objects" ON storage.objects;
CREATE POLICY "Customers manage only their own vault objects"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'customer-vault'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'customer-vault'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. shop-assets: {shop_id}/{filename}
--    Public read for logos; shop owners and super admins manage uploads.

DROP POLICY IF EXISTS "Public can view shop assets" ON storage.objects;
CREATE POLICY "Public can view shop assets"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'shop-assets');

DROP POLICY IF EXISTS "Shop owners and super admins can manage shop assets" ON storage.objects;
CREATE POLICY "Shop owners and super admins can manage shop assets"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'shop-assets'
    AND (
      public.is_super_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.is_shop_owner(((storage.foldername(name))[1])::uuid)
      )
    )
  )
  WITH CHECK (
    bucket_id = 'shop-assets'
    AND (
      public.is_super_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.is_shop_owner(((storage.foldername(name))[1])::uuid)
      )
    )
  );
