import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

export async function GET(request: NextRequest) {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const orderNumber = String(request.nextUrl.searchParams.get('orderNumber') ?? '').trim()
  const docId = String(request.nextUrl.searchParams.get('docId') ?? '').trim()
  if (!orderNumber) {
    return NextResponse.json({ error: 'orderNumber is required.' }, { status: 400 })
  }

  const shopId = auth.ctx.membership.shopId
  const shopDb = await getShopDataClient(shopId)

  const { data: orderRow } = await shopDb.client
    .from('orders')
    .select('id')
    .eq('shop_id', shopId)
    .eq('order_number', orderNumber)
    .maybeSingle()

  if (!orderRow) {
    return NextResponse.json({ error: 'Order not found for your shop.' }, { status: 404 })
  }

  let docQuery = shopDb.client
    .from('order_documents')
    .select('storage_path, original_filename, mime_type, deleted_at')
    .eq('order_id', orderRow.id)
    .eq('shop_id', shopId)

  if (docId) {
    docQuery = docQuery.eq('id', docId)
  }

  const { data: docRow } = await docQuery
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!docRow || docRow.deleted_at) {
    return NextResponse.json(
      { error: 'Document has been permanently deleted according to the retention policy.' },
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
