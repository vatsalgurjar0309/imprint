import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { purgeShopOrderDocuments } from '@/lib/storage/cleanup'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

/**
 * GET /api/owner/documents/purge
 * Returns active storage usage stats for the authenticated shop owner.
 */
export async function GET() {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const shopId = auth.ctx.membership.shopId
  const admin = createSupabaseAdminClient()
  const nowMs = Date.now()

  const [{ data: docs }, { data: orders }] = await Promise.all([
    admin
      .from('order_documents')
      .select('id, order_id, file_size, deletion_scheduled_at')
      .eq('shop_id', shopId)
      .is('deleted_at', null),
    admin
      .from('orders')
      .select('id, status')
      .eq('shop_id', shopId),
  ])

  const statusByOrderId = new Map((orders ?? []).map((o) => [o.id, o.status]))

  let activeFileCount = 0
  let activeBytes = 0
  let finishedFileCount = 0
  let finishedBytes = 0
  let expiredFileCount = 0
  let expiredBytes = 0

  for (const d of docs ?? []) {
    const size = Number(d.file_size || 0)
    activeFileCount += 1
    activeBytes += size

    const status = statusByOrderId.get(d.order_id)
    if (status === 'completed' || status === 'rejected' || status === 'cancelled') {
      finishedFileCount += 1
      finishedBytes += size
    }

    if (
      d.deletion_scheduled_at &&
      new Date(d.deletion_scheduled_at).getTime() <= nowMs
    ) {
      expiredFileCount += 1
      expiredBytes += size
    }
  }

  return NextResponse.json({
    activeFileCount,
    activeBytes,
    finishedFileCount,
    finishedBytes,
    expiredFileCount,
    expiredBytes,
  })
}

/**
 * POST /api/owner/documents/purge
 * Permanently deletes stored customer files from Supabase Storage (`order-documents`)
 * for the authenticated shop owner's shop only.
 */
export async function POST(request: NextRequest) {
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

  const mode = body.mode
  if (mode !== 'order' && mode !== 'expired' && mode !== 'older_than') {
    return NextResponse.json({ error: 'Unsupported purge mode.' }, { status: 400 })
  }

  const shopId = auth.ctx.membership.shopId
  const admin = createSupabaseAdminClient()

  try {
    const result = await purgeShopOrderDocuments({
      admin,
      shopId,
      mode,
      orderNumber:
        typeof body.orderNumber === 'string' ? body.orderNumber.trim() : undefined,
      days: typeof body.days === 'number' ? body.days : undefined,
    })

    return NextResponse.json({
      ok: true,
      ...result,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to delete files.' },
      { status: 400 },
    )
  }
}
