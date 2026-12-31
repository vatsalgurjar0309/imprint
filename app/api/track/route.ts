import { NextResponse, type NextRequest } from 'next/server'
import { normalizePhone } from '@/lib/format'
import { mapOrderRows } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

/**
 * Public order tracking lookup requiring BOTH order ID and matching 10-digit mobile number.
 * Resolves the order's shop via central routing index and fetches full order details
 * from that shop's dedicated (or fallback central) Supabase database.
 */
export async function GET(request: NextRequest) {
  const orderNumber = String(request.nextUrl.searchParams.get('order') ?? '')
    .trim()
    .toUpperCase()
  const phone = normalizePhone(String(request.nextUrl.searchParams.get('phone') ?? ''))

  if (!orderNumber || phone.length !== 10) {
    return NextResponse.json(
      { error: 'Enter both your order ID and 10-digit mobile number.' },
      { status: 400 },
    )
  }

  const central = createSupabaseAdminClient()

  // Locate which shop owns this order_number via central routing index or fallback central orders
  let targetShopId: string | null = null
  const { data: idxRow } = await central
    .from('order_routing_index')
    .select('shop_id')
    .eq('order_number', orderNumber)
    .eq('customer_phone', phone)
    .maybeSingle()

  if (idxRow?.shop_id) {
    targetShopId = idxRow.shop_id
  } else {
    const { data: legacyOrder } = await central
      .from('orders')
      .select('shop_id')
      .eq('order_number', orderNumber)
      .eq('customer_phone', phone)
      .maybeSingle()
    targetShopId = legacyOrder?.shop_id ?? null
  }

  if (!targetShopId) {
    return NextResponse.json(
      { error: 'No matching order found for that order ID and mobile number.' },
      { status: 404 },
    )
  }

  const shopDb = await getShopDataClient(targetShopId)
  const [{ data: orderRow }, { data: shopRow }] = await Promise.all([
    shopDb.client
      .from('orders')
      .select('*')
      .eq('order_number', orderNumber)
      .eq('customer_phone', phone)
      .maybeSingle(),
    central
      .from('shops')
      .select('id, name, slug, address, city, state, pincode, contact_number, operating_hours')
      .eq('id', targetShopId)
      .maybeSingle(),
  ])

  if (!orderRow) {
    return NextResponse.json(
      { error: 'No matching order found for that order ID and mobile number.' },
      { status: 404 },
    )
  }

  const { data: docRows } = await shopDb.client
    .from('order_documents')
    .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
    .eq('order_id', orderRow.id)

  const [mappedOrder] = mapOrderRows([orderRow], docRows ?? [])

  return NextResponse.json({
    order: mappedOrder,
    shop: shopRow
      ? {
          id: shopRow.id,
          slug: shopRow.slug,
          name: shopRow.name,
          address: [shopRow.address, shopRow.city, `${shopRow.state} ${shopRow.pincode}`.trim()]
            .filter(Boolean)
            .join(', '),
          phone: shopRow.contact_number,
          hours: shopRow.operating_hours,
        }
      : null,
  })
}
