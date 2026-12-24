# PrintFlow Storage & Automated Document Retention Guide

Defined in `supabase/migrations/202612240003_storage_buckets.sql` and `202612240004_retention_and_cron.sql`.

---

## Storage Buckets

| Bucket ID | Visibility | Max File Size | Allowed MIME Types | Path Convention |
| :--- | :--- | :--- | :--- | :--- |
| `order-documents` | **Private** | 50 MB | PDF, DOC, DOCX, JPG, PNG | `{shop_id}/{customer_auth_uid}/{uuid}.{ext}` |
| `customer-vault` | **Private** | 50 MB | PDF, DOC, DOCX, JPG, PNG | `{customer_auth_uid}/{uuid}.{ext}` |
| `shop-assets` | **Public read** | 5 MB | JPEG, PNG, WebP, SVG | `{shop_id}/{filename}` |

### Access Control Rules
- **`order-documents`**:
  - Only phone-verified customers (`customers.phone_verified = true`) can upload into `{shop_id}/{auth.uid()}/...` for an `active` shop.
  - Authorized `shop_members` of `{shop_id}` can generate short-lived signed URLs (e.g., 5 minutes TTL) only while `order_documents.deleted_at IS NULL`.
  - No public URLs are ever exposed for customer order documents.
- **`customer-vault`**:
  - Strictly scoped to `auth.uid()::text = (storage.foldername(name))[1]`.
  - Shopkeepers and other customers have zero read or write access.
  - Reusing a vault document for an order copies or references securely without exposing the customer's vault folder to the shop.

---

## Automated Document Retention Policy

Retention starts when an order reaches a terminal state (`completed`, `rejected`, or `cancelled`), **not** at upload time:

| Shop Setting | Completed Order Retention | Rejected / Cancelled Order |
| :--- | :--- | :--- |
| `retention_days = 7` (default) | Deleted 7 days after `completed_at` | Deleted after 24 hours |
| `retention_days = 5` | Deleted 5 days after `completed_at` | Deleted after 24 hours |
| `retention_days = 3` | Deleted 3 days after `completed_at` | Deleted after 24 hours |
| `retention_days = 1` | Deleted 1 day after `completed_at` | Deleted after 24 hours |
| `retention_days = 0` or `immediate_deletion = true` | Deleted immediately | Deleted immediately |

### Critical Guarantees
1. **Customer Vault Protection**: Automated cleanup only queries `public.order_documents` and deletes objects from the `order-documents` bucket. It **never** touches `public.customer_documents` or `customer-vault`.
2. **Auditability**: When a file is purged from storage, `order_documents.deleted_at` is timestamped and `deletion_status` is set to `'deleted'` (or `'failed'` if storage deletion errored, allowing safe retry).
3. **Orphan / Incomplete Uploads**: Files in `order-documents` older than 24 hours with no matching `order_documents` row are purged by the same scheduled job.
