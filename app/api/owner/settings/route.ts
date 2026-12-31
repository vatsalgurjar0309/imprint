import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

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

  // Strictly block shop owners from modifying Supabase DB credentials or quotas directly
  if (
    body.supabaseUrl !== undefined ||
    body.serviceRoleKey !== undefined ||
    body.storageQuotaMb !== undefined
  ) {
    return NextResponse.json(
      {
        error:
          'Database URL and storage quota changes require Super Admin approval. Please contact the platform administrator.',
      },
      { status: 403 },
    )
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

  const settingsPatch: Record<string, unknown> = {}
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
  if (typeof body.maxFileSizeMb === 'number') {
    const cleanMb = Math.round(body.maxFileSizeMb)
    if (cleanMb < 5 || cleanMb > 100) {
      return NextResponse.json(
        { error: 'Max file upload size must be between 5 MB and 100 MB.' },
        { status: 400 },
      )
    }
    settingsPatch.max_file_size_mb = cleanMb
  }
  if (typeof body.maxFilesPerOrder === 'number') {
    const cleanCount = Math.round(body.maxFilesPerOrder)
    if (cleanCount < 1 || cleanCount > 25) {
      return NextResponse.json(
        { error: 'Max files per order must be between 1 and 25.' },
        { status: 400 },
      )
    }
    settingsPatch.max_files_per_order = cleanCount
  }
  if (typeof body.requirePresenceCheck === 'boolean') {
    settingsPatch.require_presence_check = body.requirePresenceCheck
  }
  if (body.shopLatitude === null || typeof body.shopLatitude === 'number') {
    settingsPatch.shop_latitude = body.shopLatitude
  }
  if (body.shopLongitude === null || typeof body.shopLongitude === 'number') {
    settingsPatch.shop_longitude = body.shopLongitude
  }
  if (typeof body.presenceRadiusMeters === 'number') {
    const r = Math.round(body.presenceRadiusMeters)
    if (r < 50 || r > 2000) {
      return NextResponse.json(
        { error: 'GPS radius must be between 50m and 2000m.' },
        { status: 400 },
      )
    }
    settingsPatch.presence_radius_meters = r
  }
  let newCounterPin: string | undefined
  if (body.rotateCounterPin === true) {
    newCounterPin = String(Math.floor(1000 + Math.random() * 9000))
    settingsPatch.counter_pin = newCounterPin
  }

  if (Object.keys(settingsPatch).length === 0) {
    return NextResponse.json({ error: 'No valid settings supplied.' }, { status: 400 })
  }

  const { error } = await admin
    .from('shop_settings')
    .update(settingsPatch as never)
    .eq('shop_id', shopId)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, ...(newCounterPin ? { counterPin: newCounterPin } : {}) })
}
