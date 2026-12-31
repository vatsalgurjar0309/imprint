import { NextResponse, type NextRequest } from 'next/server'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

export async function GET(request: NextRequest) {
  const session = await getCustomerSession()
  if (!session) {
    return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  }

  const orderNumber = String(request.nextUrl.searchParams.get('orderNumber') ?? '').trim()
  const docId = String(request.nextUrl.searchParams.get('docId') ?? '').trim()
  if (!orderNumber) {
    return NextResponse.json({ error: 'orderNumber is required.' }, { status: 400 })
  }

  const central = createSupabaseAdminClient()
  let targetShopId: string | null = null

  const { data: idxRow } = await central
    .from('order_routing_index')
    .select('shop_id')
    .eq('order_number', orderNumber)
    .eq('customer_phone', session.phone)
    .maybeSingle()

  if (idxRow?.shop_id) {
    targetShopId = idxRow.shop_id
  } else {
    const { data: legacyOrder } = await central
      .from('orders')
      .select('shop_id')
      .eq('order_number', orderNumber)
      .eq('customer_phone', session.phone)
      .maybeSingle()
    targetShopId = legacyOrder?.shop_id ?? null
  }

  if (!targetShopId) {
    return NextResponse.json({ error: 'Order not found for your account.' }, { status: 404 })
  }

  const shopDb = await getShopDataClient(targetShopId)
  const { data: orderRow } = await shopDb.client
    .from('orders')
    .select('id')
    .eq('order_number', orderNumber)
    .eq('customer_phone', session.phone)
    .maybeSingle()

  if (!orderRow) {
    return NextResponse.json({ error: 'Order not found for your account.' }, { status: 404 })
  }

  let docQuery = shopDb.client
    .from('order_documents')
    .select('storage_path, original_filename, mime_type, deleted_at')
    .eq('order_id', orderRow.id)

  if (docId) {
    docQuery = docQuery.eq('id', docId)
  }

  const { data: docRow } = await docQuery
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!docRow || docRow.deleted_at) {
    return NextResponse.json(
      { error: 'The temporary order document has already been deleted.' },
      { status: 404 },
    )
  }

  const { data: signed, error: signErr } = await shopDb.client.storage
    .from('order-documents')
    .createSignedUrl(docRow.storage_path, 300)

  if (signErr || !signed) {
    return NextResponse.json(
      { error: signErr?.message || 'Unable to create document preview URL.' },
      { status: 500 },
    )
  }

  return NextResponse.json({
    url: signed.signedUrl,
    filename: docRow.original_filename,
    mimeType: docRow.mime_type,
  })
}
