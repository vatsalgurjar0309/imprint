import type { Metadata } from 'next'
import { AccountView } from '@/components/customer/account-view'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { loadCustomerOrdersAcrossShops } from '@/lib/shops/customer-orders'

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

  const initialOrders = await loadCustomerOrdersAcrossShops(session.phone, shopSlug)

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
