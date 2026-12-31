import { ManageShops, type AdminShopRow } from '@/components/admin/manage-shops'
import { requireSuperAdminPage } from '@/lib/auth/session'
import { getShopStorageUsage } from '@/lib/storage/stats'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export default async function AdminShopsPage() {
  await requireSuperAdminPage()
  const admin = createSupabaseAdminClient()

  const [{ data: shops }, { data: members }, { data: profiles }, { data: routingOrders }, { data: legacyOrders }] =
    await Promise.all([
      admin
        .from('shops')
        .select('id, shop_code, name, slug, city, state, contact_number, status, created_at')
        .neq('status', 'deleted')
        .order('created_at', { ascending: false }),
      admin.from('shop_members').select('shop_id, user_id, role'),
      admin.from('profiles').select('id, full_name, email, phone_number'),
      admin.from('order_routing_index').select('order_number, shop_id'),
      admin.from('orders').select('order_number, shop_id'),
    ])

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]))
  const ownerByShop = new Map<
    string,
    { id: string; full_name: string; email: string | null; phone_number: string | null }
  >()

  for (const m of members ?? []) {
    if (m.role === 'owner' && !ownerByShop.has(m.shop_id)) {
      const p = profileMap.get(m.user_id)
      if (p) ownerByShop.set(m.shop_id, p)
    }
  }

  const uniqueOrdersByShop = new Map<string, Set<string>>()
  for (const o of [...(legacyOrders ?? []), ...(routingOrders ?? [])]) {
    if (!uniqueOrdersByShop.has(o.shop_id)) uniqueOrdersByShop.set(o.shop_id, new Set())
    uniqueOrdersByShop.get(o.shop_id)!.add(o.order_number)
  }

  const shopList = shops ?? []
  const storageResults = await Promise.allSettled(
    shopList.map((s) => getShopStorageUsage(s.id)),
  )

  const rows: AdminShopRow[] = shopList.map((shop, idx) => {
    const st = storageResults[idx]
    const usage = st.status === 'fulfilled' ? st.value : null
    return {
      ...shop,
      owner: ownerByShop.get(shop.id) ?? null,
      order_count: uniqueOrdersByShop.get(shop.id)?.size ?? 0,
      storage: usage
        ? {
            mode: usage.mode,
            totalUsedBytes: usage.totalUsedBytes,
            quotaBytes: usage.quotaBytes,
            percentUsed: usage.percentUsed,
            activeFileCount: usage.activeFileCount,
          }
        : null,
    }
  })

  return <ManageShops initialShops={rows} />
}
