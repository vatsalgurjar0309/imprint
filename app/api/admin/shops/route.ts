import { NextResponse, type NextRequest } from 'next/server'
import { requireSuperAdminApi } from '@/lib/auth/session'
import { createShopWithOwner } from '@/lib/admin/shops'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const admin = createSupabaseAdminClient()
  const [{ data: shops, error: shopErr }, { data: members }, { data: profiles }, { data: orders }] =
    await Promise.all([
      admin.from('shops').select('*').neq('status', 'deleted').order('created_at', { ascending: false }),
      admin.from('shop_members').select('shop_id, user_id, role'),
      admin.from('profiles').select('id, full_name, email, phone_number, role'),
      admin.from('orders').select('id, shop_id, status'),
    ])

  if (shopErr) {
    return NextResponse.json({ error: shopErr.message }, { status: 500 })
  }

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]))
  const ownerByShop = new Map<string, { id: string; full_name: string; email: string | null; phone_number: string | null }>()
  for (const m of members ?? []) {
    if (m.role === 'owner' && !ownerByShop.has(m.shop_id)) {
      const p = profileMap.get(m.user_id)
      if (p) ownerByShop.set(m.shop_id, p)
    }
  }

  const orderCountByShop = new Map<string, number>()
  for (const o of orders ?? []) {
    orderCountByShop.set(o.shop_id, (orderCountByShop.get(o.shop_id) ?? 0) + 1)
  }

  const items = (shops ?? []).map((shop) => ({
    ...shop,
    owner: ownerByShop.get(shop.id) ?? null,
    order_count: orderCountByShop.get(shop.id) ?? 0,
  }))

  return NextResponse.json({ shops: items })
}

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const requiredFields = [
    'name',
    'ownerName',
    'ownerEmail',
    'ownerPhone',
    'address',
    'city',
    'state',
    'pincode',
    'contactNumber',
  ] as const

  for (const field of requiredFields) {
    if (typeof body[field] !== 'string' || !body[field].trim()) {
      return NextResponse.json(
        { error: `Missing required field: ${field}` },
        { status: 400 },
      )
    }
  }

  const passwordSetupMode =
    body.passwordSetupMode === 'temporary_password' ? 'temporary_password' : 'invite'

  if (
    passwordSetupMode === 'temporary_password' &&
    (typeof body.initialPassword !== 'string' || body.initialPassword.length < 8)
  ) {
    return NextResponse.json(
      { error: 'Initial password must be at least 8 characters long.' },
      { status: 400 },
    )
  }

  const customUrl =
    typeof body.supabaseUrl === 'string' ? body.supabaseUrl.trim() : ''
  const customServiceKey =
    typeof body.serviceRoleKey === 'string' ? body.serviceRoleKey.trim() : ''
  const customPublishableKey =
    typeof body.publishableKey === 'string' ? body.publishableKey.trim() : ''
  const customQuotaMb =
    typeof body.storageQuotaMb === 'number' ? body.storageQuotaMb : undefined

  try {
    const appOrigin =
      process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin

    const result = await createShopWithOwner(
      {
        name: String(body.name),
        ownerName: String(body.ownerName),
        ownerEmail: String(body.ownerEmail),
        ownerPhone: String(body.ownerPhone),
        address: String(body.address),
        city: String(body.city),
        state: String(body.state),
        pincode: String(body.pincode),
        contactNumber: String(body.contactNumber),
        operatingHours:
          typeof body.operatingHours === 'string' ? body.operatingHours : undefined,
        description:
          typeof body.description === 'string' ? body.description : undefined,
        logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : undefined,
        passwordSetupMode,
        initialPassword:
          typeof body.initialPassword === 'string' ? body.initialPassword : undefined,
        appOrigin,
        ...(customUrl && customServiceKey
          ? {
              dedicatedDatabase: {
                supabaseUrl: customUrl,
                publishableKey: customPublishableKey,
                serviceRoleKey: customServiceKey,
                storageQuotaMb: customQuotaMb,
              },
            }
          : {}),
      },
      auth.ctx.userId,
    )

    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create shop.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
