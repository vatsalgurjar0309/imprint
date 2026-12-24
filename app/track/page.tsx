import type { Metadata } from 'next'
import { TrackOrder } from '@/components/customer/track-order'

export const metadata: Metadata = {
  title: 'Track your order',
  description: 'Check the status of your printing order with your order ID and mobile number.',
}

export default async function TrackPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>
}) {
  const { order } = await searchParams

  return <TrackOrder initialOrderId={typeof order === 'string' ? order : undefined} />
}
