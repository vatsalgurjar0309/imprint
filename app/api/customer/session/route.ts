import { NextResponse, type NextRequest } from 'next/server'
import {
  buildCustomerSessionCookieOptions,
  CUSTOMER_SESSION_TTL_MS,
  encodeCustomerSessionToken,
  getCustomerSession,
} from '@/lib/auth/customer-session'
import { normalizePhone } from '@/lib/format'
import { haversineDistanceMeters } from '@/lib/geo/distance'
import { mapOrderRows } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getShopDataClient } from '@/lib/supabase/tenant-db'
import type { Order } from '@/lib/types'

const SMS_OTP_ENABLED = process.env.NEXT_PUBLIC_SMS_OTP_ENABLED === 'true'

async function loadShopScopedOrders(shopId: string, phone: string): Promise<Order[]> {
  const shopDb = await getShopDataClient(shopId)
  const { data: orderRows } = await shopDb.client
    .from('orders')
    .select('*')
    .eq('shop_id', shopId)
    .eq('customer_phone', phone)
    .order('created_at', { ascending: false })
    .limit(50)

  const list = orderRows ?? []
  const orderIds = list.map((o) => o.id)
  const { data: docRows } =
    orderIds.length > 0
      ? await shopDb.client
          .from('order_documents')
          .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
          .in('order_id', orderIds)
      : { data: [] }

  return mapOrderRows(list, docRows ?? [])
}

export async function GET(request: NextRequest) {
  const session = await getCustomerSession()
  if (!session) {
    return NextResponse.json({ authenticated: false, customer: null, orders: [] })
  }

  const shopId = request.nextUrl.searchParams.get('shopId')?.trim() || null
  const orders = shopId ? await loadShopScopedOrders(shopId, session.phone) : []

  return NextResponse.json({
    authenticated: true,
    customer: {
      id: session.customerId,
      name: session.name,
      phone: session.phone,
      phoneVerified: session.phoneVerified,
      presenceShopIds: session.presenceShopIds ?? [],
    },
    orders,
  })
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const phone = normalizePhone(typeof body.phone === 'string' ? body.phone : '')
  const shopId = typeof body.shopId === 'string' ? body.shopId.trim() : null
  const counterCode =
    typeof body.counterCode === 'string' ? body.counterCode.trim() : ''
  const gpsRaw = body.gps as { lat?: unknown; lng?: unknown } | undefined
  const gps =
    gpsRaw &&
    typeof gpsRaw.lat === 'number' &&
    typeof gpsRaw.lng === 'number' &&
    Number.isFinite(gpsRaw.lat) &&
    Number.isFinite(gpsRaw.lng)
      ? { lat: gpsRaw.lat, lng: gpsRaw.lng }
      : null

  if (name.length < 2) {
    return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 })
  }
  if (phone.length !== 10) {
    return NextResponse.json(
      { error: 'Please enter a valid 10-digit mobile number (with or without +91).' },
      { status: 400 },
    )
  }

  const central = createSupabaseAdminClient()
  const existingSession = await getCustomerSession()
  const verifiedShopIds = new Set(existingSession?.presenceShopIds ?? [])

  // Parallel check: auth OTP user + shop settings (if signing into a shop)
  const [authUserRes, settingsRes] = await Promise.all([
    (async () => {
      try {
        const supabase = await createSupabaseServerClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()
        return user
      } catch {
        return null
      }
    })(),
    shopId
      ? central.from('shop_settings').select('*').eq('shop_id', shopId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  let authUserId: string | null = null
  let phoneVerified = false
  if (authUserRes?.phone && normalizePhone(authUserRes.phone) === phone) {
    authUserId = authUserRes.id
    phoneVerified = true
  }

  if (SMS_OTP_ENABLED && !phoneVerified) {
    return NextResponse.json(
      { error: 'Please verify your mobile number using the SMS OTP first.' },
      { status: 401 },
    )
  }

  // Enforce physical presence verification (GPS radius OR 4-digit Counter Code) when enabled
  if (shopId) {
    const ext = settingsRes.data as
      | (typeof settingsRes.data & {
          require_presence_check?: boolean
          shop_latitude?: number | null
          shop_longitude?: number | null
          presence_radius_meters?: number
          counter_pin?: string
        })
      | null

    const requirePresence = Boolean(ext?.require_presence_check)
    if (requirePresence && !verifiedShopIds.has(shopId)) {
      const shopLat = ext?.shop_latitude
      const shopLng = ext?.shop_longitude
      const radiusMeters = Number(ext?.presence_radius_meters ?? 200)
      const counterPin = String(ext?.counter_pin ?? '').trim()

      let verifiedNow = false
      if (counterCode && counterPin && counterCode === counterPin) {
        verifiedNow = true
      } else if (gps && typeof shopLat === 'number' && typeof shopLng === 'number') {
        const dist = haversineDistanceMeters(gps.lat, gps.lng, shopLat, shopLng)
        if (dist <= radiusMeters) {
          verifiedNow = true
        } else {
          return NextResponse.json(
            {
              presenceRequired: true,
              reason: 'out_of_range',
              distanceMeters: dist,
              radiusMeters,
              error: `Your location appears ${dist}m from the shop (limit ${radiusMeters}m). Enter Today's 4-digit Counter Code shown at the desk.`,
            },
            { status: 403 },
          )
        }
      } else if (counterCode) {
        return NextResponse.json(
          {
            presenceRequired: true,
            reason: 'invalid_pin',
            error: "Incorrect 4-digit Counter Code. Check today's code at the shop desk.",
          },
          { status: 403 },
        )
      }

      if (!verifiedNow) {
        return NextResponse.json(
          {
            presenceRequired: true,
            reason: 'verification_needed',
            error:
              "Location unavailable — enter Today's 4-digit Counter Code displayed at the shop.",
          },
          { status: 403 },
        )
      }

      verifiedShopIds.add(shopId)
    }
  }

  const { data: existing } = await central
    .from('customers')
    .select('id, user_id, phone_verified')
    .eq('phone_number', phone)
    .maybeSingle()

  let customerId: string
  if (existing) {
    customerId = existing.id
    await central
      .from('customers')
      .update({
        full_name: name,
        ...(authUserId && !existing.user_id ? { user_id: authUserId } : {}),
        ...(phoneVerified && !existing.phone_verified
          ? { phone_verified: true, verified_at: new Date().toISOString() }
          : {}),
      })
      .eq('id', customerId)
  } else {
    const { data: inserted, error: insErr } = await central
      .from('customers')
      .insert({
        user_id: authUserId,
        full_name: name,
        phone_number: phone,
        phone_verified: phoneVerified,
        verified_at: phoneVerified ? new Date().toISOString() : null,
      })
      .select('id')
      .single()

    if (insErr || !inserted) {
      return NextResponse.json(
        { error: insErr?.message || 'Unable to sign in customer.' },
        { status: 500 },
      )
    }
    customerId = inserted.id
  }

  const orders = shopId ? await loadShopScopedOrders(shopId, phone) : []
  const presenceShopIds = Array.from(verifiedShopIds)

  const token = encodeCustomerSessionToken({
    customerId,
    phone,
    name,
    phoneVerified: phoneVerified || Boolean(existing?.phone_verified),
    presenceShopIds,
    exp: Date.now() + CUSTOMER_SESSION_TTL_MS,
  })

  const response = NextResponse.json({
    authenticated: true,
    customer: {
      id: customerId,
      name,
      phone,
      phoneVerified: phoneVerified || Boolean(existing?.phone_verified),
      presenceShopIds,
    },
    orders,
  })

  const cookieOpts = buildCustomerSessionCookieOptions()
  response.cookies.set(cookieOpts.name, token, cookieOpts)
  return response
}
