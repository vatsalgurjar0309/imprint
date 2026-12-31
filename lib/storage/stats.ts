import 'server-only'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient, type ShopDbMode } from '@/lib/supabase/tenant-db'

export interface ShopStorageStats {
  mode: ShopDbMode
  supabaseUrl: string
  dbBytes: number
  storageBytes: number
  totalUsedBytes: number
  quotaMb: number
  quotaBytes: number
  percentUsed: number
  remainingBytes: number
  activeFileCount: number
  activeBytes: number
  finishedFileCount: number
  finishedBytes: number
  expiredFileCount: number
  expiredBytes: number
  orderCount: number
  customerCount: number
}

export async function getShopStorageUsage(shopId: string): Promise<ShopStorageStats> {
  const central = createSupabaseAdminClient()
  const [{ data: settingsRow }, shopDb] = await Promise.all([
    central.from('shop_settings').select('*').eq('shop_id', shopId).maybeSingle(),
    getShopDataClient(shopId),
  ])

  const quotaMb = Number(
    (settingsRow as { storage_quota_mb?: number } | null)?.storage_quota_mb ?? 1024,
  )
  const quotaBytes = Math.max(100, quotaMb) * 1024 * 1024

  const nowMs = Date.now()
  const [{ data: docs }, { data: orders }, rpcRes] = await Promise.all([
    shopDb.client
      .from('order_documents')
      .select('id, order_id, file_size, deletion_scheduled_at')
      .eq('shop_id', shopId)
      .is('deleted_at', null),
    shopDb.client.from('orders').select('id, status, customer_id').eq('shop_id', shopId),
    shopDb.client.rpc('get_shop_storage_stats'),
  ])

  const orderList = orders ?? []
  const statusByOrderId = new Map(orderList.map((o) => [o.id, o.status]))

  let activeFileCount = 0
  let activeBytes = 0
  let finishedFileCount = 0
  let finishedBytes = 0
  let expiredFileCount = 0
  let expiredBytes = 0

  for (const d of docs ?? []) {
    const size = Number(d.file_size || 0)
    activeFileCount += 1
    activeBytes += size

    const status = statusByOrderId.get(d.order_id)
    if (status === 'completed' || status === 'rejected' || status === 'cancelled') {
      finishedFileCount += 1
      finishedBytes += size
    }

    if (d.deletion_scheduled_at && new Date(d.deletion_scheduled_at).getTime() <= nowMs) {
      expiredFileCount += 1
      expiredBytes += size
    }
  }

  let dbBytes = orderList.length * 2048
  let storageBytes = activeBytes
  let orderCount = orderList.length
  let customerCount = new Set(orderList.map((o) => o.customer_id)).size

  const rpcRow =
    !rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length > 0
      ? rpcRes.data[0]
      : null

  if (rpcRow && shopDb.mode === 'dedicated') {
    dbBytes = Number(rpcRow.db_bytes ?? dbBytes)
    storageBytes = Math.max(activeBytes, Number(rpcRow.storage_bytes ?? activeBytes))
    orderCount = Number(rpcRow.order_count ?? orderCount)
    customerCount = Number(rpcRow.customer_count ?? customerCount)
  }

  const totalUsedBytes = dbBytes + storageBytes
  const remainingBytes = Math.max(0, quotaBytes - totalUsedBytes)
  const percentUsed = Math.min(100, Math.round((totalUsedBytes / quotaBytes) * 1000) / 10)

  return {
    mode: shopDb.mode,
    supabaseUrl: shopDb.supabaseUrl,
    dbBytes,
    storageBytes,
    totalUsedBytes,
    quotaMb,
    quotaBytes,
    percentUsed,
    remainingBytes,
    activeFileCount,
    activeBytes,
    finishedFileCount,
    finishedBytes,
    expiredFileCount,
    expiredBytes,
    orderCount,
    customerCount,
  }
}
