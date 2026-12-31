import { NextResponse, type NextRequest } from 'next/server'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { loadCustomerOrdersAcrossShops } from '@/lib/shops/customer-orders'

export async function GET(request: NextRequest) {
  const session = await getCustomerSession()
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 })
  }

  const shopSlug = request.nextUrl.searchParams.get('shop')?.trim().toLowerCase() || undefined
  const orders = await loadCustomerOrdersAcrossShops(session.phone, shopSlug)

  return NextResponse.json({
    authenticated: true,
    customer: {
      id: session.customerId,
      name: session.name,
      phone: session.phone,
      phoneVerified: session.phoneVerified,
    },
    orders,
  })
}
