import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

/**
 * POST /api/owner/request-db-change
 * Allows a shop owner to send a database-change approval request to the Super Admin.
 */
export async function POST(request: NextRequest) {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: { message?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const message =
    typeof body.message === 'string' && body.message.trim()
      ? body.message.trim().slice(0, 500)
      : 'Shop owner requested an update to their dedicated Supabase connection.'

  const central = createSupabaseAdminClient()
  const shop = auth.ctx.membership.shop

  await central.from('notifications').insert({
    shop_id: shop.id,
    audience: 'admin',
    channel: 'in_app',
    title: `Database update request from ${shop.name}`,
    body: `${auth.ctx.fullName} (${auth.ctx.email ?? 'owner'}): ${message}`,
  })

  return NextResponse.json({
    ok: true,
    message: 'Your request has been sent to the Platform Administrator for approval.',
  })
}
