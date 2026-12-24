import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/database.types'

export async function PATCH(request: NextRequest) {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const shopId = auth.ctx.membership.shopId
  const admin = createSupabaseAdminClient()

  if (body.section === 'profile') {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
    const address = typeof body.address === 'string' ? body.address.trim() : ''
    const hours = typeof body.hours === 'string' ? body.hours.trim() : ''

    if (name.length < 2 || phone.length < 5 || address.length < 5 || hours.length < 3) {
      return NextResponse.json({ error: 'Complete all shop profile fields.' }, { status: 400 })
    }

    const { error } = await admin
      .from('shops')
      .update({
        name,
        contact_number: phone,
        address,
        operating_hours: hours,
      })
      .eq('id', shopId)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  }

  const settingsPatch: Database['public']['Tables']['shop_settings']['Update'] = {}
  if (typeof body.acceptingOrders === 'boolean') {
    settingsPatch.accepting_orders = body.acceptingOrders
  }
  if (typeof body.stapleSupported === 'boolean') {
    settingsPatch.staple_supported = body.stapleSupported
  }
  if (
    body.retentionDays === 0 ||
    body.retentionDays === 1 ||
    body.retentionDays === 3 ||
    body.retentionDays === 4 ||
    body.retentionDays === 5 ||
    body.retentionDays === 7
  ) {
    settingsPatch.retention_days = body.retentionDays
    settingsPatch.immediate_deletion = body.retentionDays === 0
  }

  if (Object.keys(settingsPatch).length === 0) {
    return NextResponse.json({ error: 'No valid settings supplied.' }, { status: 400 })
  }

  const { error } = await admin
    .from('shop_settings')
    .update(settingsPatch)
    .eq('shop_id', shopId)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
