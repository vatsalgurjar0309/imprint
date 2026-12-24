import { ManageOwners, type OwnerRow } from '@/components/admin/manage-owners'
import { requireSuperAdminPage } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export default async function AdminOwnersPage() {
  await requireSuperAdminPage()
  const admin = createSupabaseAdminClient()

  const [{ data: members }, { data: profiles }, { data: shops }] = await Promise.all([
    admin.from('shop_members').select('shop_id, user_id, role').eq('role', 'owner'),
    admin.from('profiles').select('id, full_name, email, phone_number'),
    admin.from('shops').select('id, name, shop_code, status').neq('status', 'deleted'),
  ])

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]))
  const shopMap = new Map((shops ?? []).map((s) => [s.id, s]))

  const owners: OwnerRow[] = []
  for (const m of members ?? []) {
    const profile = profileMap.get(m.user_id)
    const shop = shopMap.get(m.shop_id)
    if (!profile || !shop) continue
    owners.push({
      userId: profile.id,
      fullName: profile.full_name || 'Shop Owner',
      email: profile.email,
      phoneNumber: profile.phone_number,
      shopId: shop.id,
      shopName: shop.name,
      shopCode: shop.shop_code,
      shopStatus: shop.status,
    })
  }

  return <ManageOwners owners={owners} />
}
