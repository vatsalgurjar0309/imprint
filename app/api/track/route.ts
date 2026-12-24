import { NextResponse, type NextRequest } from 'next/server'
import { normalizePhone } from '@/lib/format'
import { mapOrderRows } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

/**
 * Public order tracking lookup requiring BOTH order ID and matching 10-digit mobile number.
 * Returns only sanitized status and shop display metadata (never exposes document URLs).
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

  const admin = createSupabaseAdminClient()
  const { data: orderRow, error } = await admin
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .eq('customer_phone', phone)
    .maybeSingle()

  if (error || !orderRow) {
    return NextResponse.json(
      { error: 'No matching order found for that order ID and mobile number.' },
      { status: 404 },
    )
  }

  const [{ data: shopRow }, { data: docRows }] = await Promise.all([
    admin
      .from('shops')
      .select('id, name, slug, address, city, state, pincode, contact_number, operating_hours')
      .eq('id', orderRow.shop_id)
      .maybeSingle(),
    admin
      .from('order_documents')
      .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
      .eq('order_id', orderRow.id),
  ])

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
