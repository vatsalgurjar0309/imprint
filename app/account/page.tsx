import type { Metadata } from 'next'
import {
  AccountView,
  type AccountOrder,
} from '@/components/customer/account-view'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { mapOrderRows } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { VaultDocument } from '@/lib/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'My account',
  description: 'View your printing orders, saved documents and contact details.',
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; shop?: string }>
}) {
  const { tab, shop } = await searchParams
  const initialTab = tab === 'vault' ? 'vault' : tab === 'settings' ? 'settings' : 'orders'
  const shopSlug = typeof shop === 'string' && shop.trim() ? shop.trim().toLowerCase() : undefined

  const session = await getCustomerSession()

  if (!session) {
    return (
      <AccountView
        initialTab={initialTab}
        initialCustomer={null}
        initialOrders={[]}
        initialVault={[]}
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

  const [{ data: orderRows }, { data: vaultRows }] = await Promise.all([
    ordersQuery,
    admin
      .from('customer_documents')
      .select('id, original_filename, file_size, page_count, created_at')
      .eq('customer_id', session.customerId)
      .order('created_at', { ascending: false }),
  ])

  const orderList = orderRows ?? []
  const orderIds = orderList.map((o) => o.id)
  const shopIds = Array.from(new Set(orderList.map((o) => o.shop_id)))

  const [{ data: docRows }, { data: shopRows }] = await Promise.all([
    orderIds.length > 0
      ? admin
          .from('order_documents')
          .select('order_id, original_filename, file_size, page_count')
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

  const initialVault: VaultDocument[] = (vaultRows ?? []).map((v) => ({
    id: v.id,
    name: v.original_filename,
    sizeKb: Math.max(1, Math.round(v.file_size / 1024)),
    pages: v.page_count,
    addedAt: new Date(v.created_at).getTime(),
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
      initialVault={initialVault}
      shopSlug={shopSlug}
    />
  )
}
