import type { Metadata } from 'next'
import { AccountView } from '@/components/customer/account-view'

export const metadata: Metadata = {
  title: 'My account',
  description: 'View your printing orders, saved documents and contact details.',
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  const initialTab = tab === 'vault' ? 'vault' : tab === 'settings' ? 'settings' : 'orders'

  return <AccountView initialTab={initialTab} />
}
