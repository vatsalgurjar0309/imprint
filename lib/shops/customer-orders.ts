import 'server-only'

import type { AccountOrder } from '@/components/customer/account-view'
import { mapOrderRows } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

export async function loadCustomerOrdersAcrossShops(
  phone: string,
  shopSlug?: string,
): Promise<AccountOrder[]> {
  const central = createSupabaseAdminClient()

  let shopFilterId: string | null = null
  if (shopSlug) {
    const { data: sRow } = await central
      .from('shops')
      .select('id')
      .eq('slug', shopSlug)
      .maybeSingle()
    shopFilterId = sRow?.id ?? null
  }

  let idxQuery = central
    .from('order_routing_index')
    .select('shop_id')
    .eq('customer_phone', phone)
    .order('created_at', { ascending: false })
    .limit(100)

  let legacyQuery = central
    .from('orders')
    .select('shop_id')
    .eq('customer_phone', phone)
    .order('created_at', { ascending: false })
    .limit(100)

  if (shopFilterId) {
    idxQuery = idxQuery.eq('shop_id', shopFilterId)
    legacyQuery = legacyQuery.eq('shop_id', shopFilterId)
  }

  const [{ data: idxRows }, { data: legacyRows }] = await Promise.all([
    idxQuery,
    legacyQuery,
  ])

  const shopIdSet = new Set<string>()
  for (const r of idxRows ?? []) shopIdSet.add(r.shop_id)
  for (const r of legacyRows ?? []) shopIdSet.add(r.shop_id)
  if (shopFilterId) shopIdSet.add(shopFilterId)

  const shopIds = Array.from(shopIdSet)
  if (shopIds.length === 0) return []

  const { data: shopRows } = await central
    .from('shops')
    .select('id, name, slug')
    .in('id', shopIds)

  const shopMap = new Map(
    (shopRows ?? []).map((s) => [s.id, { name: s.name, slug: s.slug }]),
  )

  const perShopOrders = await Promise.all(
    shopIds.map(async (sid) => {
      const shopDb = await getShopDataClient(sid)
      const { data: oRows } = await shopDb.client
        .from('orders')
        .select('*')
        .eq('shop_id', sid)
        .eq('customer_phone', phone)
        .order('created_at', { ascending: false })
        .limit(50)

      const list = oRows ?? []
      const orderIds = list.map((o) => o.id)
      const { data: dRows } =
        orderIds.length > 0
          ? await shopDb.client
              .from('order_documents')
              .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
              .in('order_id', orderIds)
          : { data: [] }

      return mapOrderRows(list, dRows ?? []).map((ord) => ({
        ...ord,
        shopName: shopMap.get(ord.shopId)?.name ?? 'Print Shop',
        shopSlug: shopMap.get(ord.shopId)?.slug ?? '',
      }))
    }),
  )

  return perShopOrders
    .flat()
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 100)
}
