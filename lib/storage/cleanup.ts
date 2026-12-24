import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

type AdminClient = SupabaseClient<Database>

export interface CleanupDocRow {
  id: string
  order_id: string
  storage_path: string
  file_size: number
}

export interface CleanupResult {
  deletedCount: number
  freedBytes: number
  failedCount: number
}

/**
 * Permanently removes files from the private `order-documents` bucket
 * and marks their `order_documents` database records as deleted.
 */
export async function permanentlyDeleteOrderDocuments(
  admin: AdminClient,
  docs: CleanupDocRow[],
): Promise<CleanupResult> {
  if (docs.length === 0) {
    return { deletedCount: 0, freedBytes: 0, failedCount: 0 }
  }

  let deletedCount = 0
  let freedBytes = 0
  let failedCount = 0
  const nowIso = new Date().toISOString()

  const batchSize = 100
  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = docs.slice(i, i + batchSize)
    const paths = batch.map((d) => d.storage_path).filter(Boolean)

    if (paths.length > 0) {
      const { error: removeErr } = await admin.storage
        .from('order-documents')
        .remove(paths)

      if (removeErr) {
        failedCount += batch.length
        await admin
          .from('order_documents')
          .update({ deletion_status: 'failed' })
          .in(
            'id',
            batch.map((d) => d.id),
          )
        continue
      }
    }

    const ids = batch.map((d) => d.id)
    const { error: updErr } = await admin
      .from('order_documents')
      .update({
        deleted_at: nowIso,
        deletion_status: 'deleted',
      })
      .in('id', ids)

    if (updErr) {
      failedCount += batch.length
    } else {
      deletedCount += batch.length
      freedBytes += batch.reduce((sum, d) => sum + Number(d.file_size || 0), 0)
    }
  }

  return { deletedCount, freedBytes, failedCount }
}

export type PurgeMode = 'order' | 'expired' | 'older_than'

export async function purgeShopOrderDocuments({
  admin,
  shopId,
  mode,
  orderNumber,
  days,
}: {
  admin: AdminClient
  shopId: string
  mode: PurgeMode
  orderNumber?: string
  days?: number
}): Promise<CleanupResult> {
  if (mode === 'order') {
    if (!orderNumber) {
      return { deletedCount: 0, freedBytes: 0, failedCount: 0 }
    }
    const { data: orderRow } = await admin
      .from('orders')
      .select('id, status')
      .eq('shop_id', shopId)
      .eq('order_number', orderNumber)
      .maybeSingle()

    if (!orderRow) {
      throw new Error('Order not found for your shop.')
    }
    if (
      orderRow.status === 'new' ||
      orderRow.status === 'accepted' ||
      orderRow.status === 'printing'
    ) {
      throw new Error('Cannot permanently delete files while an order is still active in the queue.')
    }

    const { data: docRows } = await admin
      .from('order_documents')
      .select('id, order_id, storage_path, file_size')
      .eq('shop_id', shopId)
      .eq('order_id', orderRow.id)
      .is('deleted_at', null)

    return permanentlyDeleteOrderDocuments(admin, docRows ?? [])
  }

  if (mode === 'expired') {
    const nowIso = new Date().toISOString()
    const { data: docRows } = await admin
      .from('order_documents')
      .select('id, order_id, storage_path, file_size')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .not('deletion_scheduled_at', 'is', null)
      .lte('deletion_scheduled_at', nowIso)

    return permanentlyDeleteOrderDocuments(admin, docRows ?? [])
  }

  // mode === 'older_than': delete files from completed/rejected/cancelled orders older than N days (0 = all finished)
  const cleanDays = Math.max(0, Math.round(days ?? 0))
  const cutoffMs = Date.now() - cleanDays * 24 * 60 * 60 * 1000

  const { data: finishedOrders } = await admin
    .from('orders')
    .select('id, completed_at, rejected_at, created_at')
    .eq('shop_id', shopId)
    .in('status', ['completed', 'rejected', 'cancelled'])

  const eligibleOrderIds = (finishedOrders ?? [])
    .filter((o) => {
      if (cleanDays === 0) return true
      const refIso = o.completed_at ?? o.rejected_at ?? o.created_at
      return new Date(refIso).getTime() <= cutoffMs
    })
    .map((o) => o.id)

  if (eligibleOrderIds.length === 0) {
    return { deletedCount: 0, freedBytes: 0, failedCount: 0 }
  }

  const { data: docRows } = await admin
    .from('order_documents')
    .select('id, order_id, storage_path, file_size')
    .eq('shop_id', shopId)
    .in('order_id', eligibleOrderIds)
    .is('deleted_at', null)

  return permanentlyDeleteOrderDocuments(admin, docRows ?? [])
}
