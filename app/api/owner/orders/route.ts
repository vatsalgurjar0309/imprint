import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/**
 * Strictly resolves shop_id from the authenticated shop owner's membership.
 * Never trusts any client-supplied shopId parameter.
 */
export async function GET(request: NextRequest) {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const requestedShopId = request.nextUrl.searchParams.get('shopId')
  if (requestedShopId && requestedShopId !== auth.ctx.membership.shopId) {
    return NextResponse.json(
      { error: 'Forbidden: you cannot access another shop.' },
      { status: 403 },
    )
  }

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('orders')
    .select('id, order_number, shop_id, customer_name, status, estimated_amount, created_at')
    .eq('shop_id', auth.ctx.membership.shopId)
    .order('created_at', { ascending: false })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    shopId: auth.ctx.membership.shopId,
    shopName: auth.ctx.membership.shop.name,
    orders: data ?? [],
  })
}
