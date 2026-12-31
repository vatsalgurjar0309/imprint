import { notFound } from 'next/navigation'
import { ShopDetailView } from '@/components/admin/shop-detail-view'
import { requireSuperAdminPage } from '@/lib/auth/session'
import { getShopStorageUsage } from '@/lib/storage/stats'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

export default async function AdminShopDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireSuperAdminPage()
  const { id } = await params
  const admin = createSupabaseAdminClient()
  const shopDb = await getShopDataClient(id)

  const [{ data: shop }, { data: member }, { data: orders }, { data: dbConn }, storageStats] =
    await Promise.all([
      admin.from('shops').select('*').eq('id', id).maybeSingle(),
      admin
        .from('shop_members')
        .select('user_id, role')
        .eq('shop_id', id)
        .eq('role', 'owner')
        .maybeSingle(),
      shopDb.client
        .from('orders')
        .select('id, order_number, customer_id, customer_name, status, estimated_amount, final_amount, created_at')
        .eq('shop_id', id)
        .order('created_at', { ascending: false }),
      admin
        .from('shop_databases')
        .select('supabase_url, publishable_key, key_last4, is_active, last_verified_at, last_error')
        .eq('shop_id', id)
        .maybeSingle(),
      getShopStorageUsage(id),
    ])

  if (!shop || shop.status === 'deleted') {
    notFound()
  }

  let owner: {
    id: string
    full_name: string
    email: string | null
    phone_number: string | null
  } | null = null

  if (member) {
    const { data: profile } = await admin
      .from('profiles')
      .select('id, full_name, email, phone_number')
      .eq('id', member.user_id)
      .maybeSingle()
    if (profile) owner = profile
  }

  const allOrders = orders ?? []
  const uniqueCustomers = new Set(allOrders.map((o) => o.customer_id)).size
  const completedOrders = allOrders.filter((o) => o.status === 'completed')
  const activeOrders = allOrders.filter((o) =>
    ['new', 'accepted', 'printing', 'ready'].includes(o.status),
  ).length
  const totalRevenue = completedOrders.reduce(
    (sum, o) => sum + Number(o.final_amount ?? o.estimated_amount),
    0,
  )

  return (
    <ShopDetailView
      data={{
        shop,
        owner,
        stats: {
          totalOrders: allOrders.length,
          activeOrders,
          completedOrders: completedOrders.length,
          totalRevenue,
          uniqueCustomers,
        },
        recentOrders: allOrders.slice(0, 10),
        databaseConnection: dbConn
          ? {
              supabaseUrl: dbConn.supabase_url,
              publishableKey: dbConn.publishable_key,
              keyLast4: dbConn.key_last4,
              isActive: dbConn.is_active,
              lastVerifiedAt: dbConn.last_verified_at,
              lastError: dbConn.last_error,
            }
          : null,
        storageStats,
      }}
    />
  )
}
