import { ManageShops, type AdminShopRow } from '@/components/admin/manage-shops'
import { requireSuperAdminPage } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export default async function AdminShopsPage() {
  await requireSuperAdminPage()
  const admin = createSupabaseAdminClient()

  const [{ data: shops }, { data: members }, { data: profiles }, { data: orders }] =
    await Promise.all([
      admin
        .from('shops')
        .select('id, shop_code, name, slug, city, state, contact_number, status, created_at')
        .neq('status', 'deleted')
        .order('created_at', { ascending: false }),
      admin.from('shop_members').select('shop_id, user_id, role'),
      admin.from('profiles').select('id, full_name, email, phone_number'),
      admin.from('orders').select('id, shop_id'),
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

  const orderCountByShop = new Map<string, number>()
  for (const o of orders ?? []) {
    orderCountByShop.set(o.shop_id, (orderCountByShop.get(o.shop_id) ?? 0) + 1)
  }

  const rows: AdminShopRow[] = (shops ?? []).map((shop) => ({
    ...shop,
    owner: ownerByShop.get(shop.id) ?? null,
    order_count: orderCountByShop.get(shop.id) ?? 0,
  }))

  return <ManageShops initialShops={rows} />
}
