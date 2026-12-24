import type { Metadata } from 'next'
import {
  AccountView,
  type AccountOrder,
} from '@/components/customer/account-view'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { mapOrderRows } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'My account',
  description: 'View your printing orders and contact details.',
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; shop?: string }>
}) {
  const { tab, shop } = await searchParams
  const initialTab = tab === 'settings' ? 'settings' : 'orders'
  const shopSlug = typeof shop === 'string' && shop.trim() ? shop.trim().toLowerCase() : undefined

  const session = await getCustomerSession()

  if (!session) {
    return (
      <AccountView
        initialTab={initialTab}
        initialCustomer={null}
        initialOrders={[]}
        shopSlug={shopSlug}
      />
    )
  }

  const admin = createSupabaseAdminClient()

  let shopFilterId: string | null = null
  if (shopSlug) {
    const { data: sRow } = await admin
      .from('shops')
      .select('id')
      .eq('slug', shopSlug)
      .maybeSingle()
    shopFilterId = sRow?.id ?? null
  }

  let ordersQuery = admin
    .from('orders')
    .select('*')
    .eq('customer_id', session.customerId)
    .order('created_at', { ascending: false })
    .limit(100)

  if (shopFilterId) {
    ordersQuery = ordersQuery.eq('shop_id', shopFilterId)
  }

  const { data: orderRows } = await ordersQuery

  const orderList = orderRows ?? []
  const orderIds = orderList.map((o) => o.id)
  const shopIds = Array.from(new Set(orderList.map((o) => o.shop_id)))

  const [{ data: docRows }, { data: shopRows }] = await Promise.all([
    orderIds.length > 0
      ? admin
          .from('order_documents')
          .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
          .in('order_id', orderIds)
      : Promise.resolve({ data: [] }),
    shopIds.length > 0
      ? admin.from('shops').select('id, name, slug').in('id', shopIds)
      : Promise.resolve({ data: [] }),
  ])

  const shopMap = new Map((shopRows ?? []).map((s) => [s.id, { name: s.name, slug: s.slug }]))
  const initialOrders: AccountOrder[] = mapOrderRows(orderList, docRows ?? []).map((ord) => ({
    ...ord,
    shopName: shopMap.get(ord.shopId)?.name ?? 'Print Shop',
    shopSlug: shopMap.get(ord.shopId)?.slug ?? '',
  }))

  return (
    <AccountView
      initialTab={initialTab}
      initialCustomer={{
        id: session.customerId,
        name: session.name,
        phone: session.phone,
        phoneVerified: session.phoneVerified,
      }}
      initialOrders={initialOrders}
      shopSlug={shopSlug}
    />
  )
}
