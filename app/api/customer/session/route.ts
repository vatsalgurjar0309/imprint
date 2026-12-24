import { NextResponse, type NextRequest } from 'next/server'
import {
  buildCustomerSessionCookieOptions,
  CUSTOMER_SESSION_TTL_MS,
  encodeCustomerSessionToken,
  getCustomerSession,
} from '@/lib/auth/customer-session'
import { normalizePhone } from '@/lib/format'
import { mapOrderRows } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const SMS_OTP_ENABLED = process.env.NEXT_PUBLIC_SMS_OTP_ENABLED === 'true'

/**
 * GET /api/customer/session?shopId=...
 * Returns the currently signed-in customer (if any) and their previous orders
 * strictly for the requested shop (or all shops if shopId is omitted for /account).
 */
export async function GET(request: NextRequest) {
  const session = await getCustomerSession()
  if (!session) {
    return NextResponse.json({ authenticated: false, customer: null, orders: [] })
  }

  const shopId = request.nextUrl.searchParams.get('shopId')?.trim() || null
  const admin = createSupabaseAdminClient()

  let query = admin
    .from('orders')
    .select('*')
    .eq('customer_id', session.customerId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (shopId) {
    query = query.eq('shop_id', shopId)
  }

  const { data: orderRows } = await query
  const orderIds = (orderRows ?? []).map((o) => o.id)

  const { data: docRows } =
    orderIds.length > 0
      ? await admin
          .from('order_documents')
          .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
          .in('order_id', orderIds)
      : { data: [] }

  return NextResponse.json({
    authenticated: true,
    customer: {
      id: session.customerId,
      name: session.name,
      phone: session.phone,
      phoneVerified: session.phoneVerified,
    },
    orders: mapOrderRows(orderRows ?? [], docRows ?? []),
  })
}

/**
 * POST /api/customer/session
 * Signs in or registers a customer with Name + 10-digit Mobile Number.
 * When NEXT_PUBLIC_SMS_OTP_ENABLED=true, requires a matching Supabase Phone Auth OTP session.
 */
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

  if (name.length < 2) {
    return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 })
  }
  if (phone.length !== 10) {
    return NextResponse.json(
      { error: 'Please enter a valid 10-digit mobile number.' },
      { status: 400 },
    )
  }

  let authUserId: string | null = null
  let phoneVerified = false

  try {
    const supabase = await createSupabaseServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user?.phone && normalizePhone(user.phone) === phone) {
      authUserId = user.id
      phoneVerified = true
    }
  } catch {
    // ignore
  }

  if (SMS_OTP_ENABLED && !phoneVerified) {
    return NextResponse.json(
      { error: 'Please verify your mobile number using the SMS OTP first.' },
      { status: 401 },
    )
  }

  const admin = createSupabaseAdminClient()

  const { data: existing } = await admin
    .from('customers')
    .select('id, user_id, phone_verified')
    .eq('phone_number', phone)
    .maybeSingle()

  let customerId: string
  if (existing) {
    customerId = existing.id
    await admin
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
    const { data: inserted, error: insErr } = await admin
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

  // Fetch this customer's previous orders for this particular shop (or all if no shopId)
  let orderQuery = admin
    .from('orders')
    .select('*')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (shopId) {
    orderQuery = orderQuery.eq('shop_id', shopId)
  }

  const { data: orderRows } = await orderQuery
  const orderIds = (orderRows ?? []).map((o) => o.id)
  const { data: docRows } =
    orderIds.length > 0
      ? await admin
          .from('order_documents')
          .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
          .in('order_id', orderIds)
      : { data: [] }

  const token = encodeCustomerSessionToken({
    customerId,
    phone,
    name,
    phoneVerified: phoneVerified || Boolean(existing?.phone_verified),
    exp: Date.now() + CUSTOMER_SESSION_TTL_MS,
  })

  const response = NextResponse.json({
    authenticated: true,
    customer: {
      id: customerId,
      name,
      phone,
      phoneVerified: phoneVerified || Boolean(existing?.phone_verified),
    },
    orders: mapOrderRows(orderRows ?? [], docRows ?? []),
  })

  const cookieOpts = buildCustomerSessionCookieOptions()
  response.cookies.set(cookieOpts.name, token, cookieOpts)
  return response
}
