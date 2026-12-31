import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { purgeShopOrderDocuments } from '@/lib/storage/cleanup'
import { getShopStorageUsage } from '@/lib/storage/stats'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

/**
 * GET /api/owner/documents/purge
 * Returns live DB + Storage usage stats for the authenticated shop owner's Supabase.
 */
export async function GET() {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const stats = await getShopStorageUsage(auth.ctx.membership.shopId)
  return NextResponse.json(stats)
}

/**
 * POST /api/owner/documents/purge
 * Permanently deletes stored customer files from the shop's `order-documents` bucket
 * while keeping customer details and order billing records intact.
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
  const shopDb = await getShopDataClient(shopId)

  try {
    const result = await purgeShopOrderDocuments({
      admin: shopDb.client,
      shopId,
      mode,
      orderNumber:
        typeof body.orderNumber === 'string' ? body.orderNumber.trim() : undefined,
      days: typeof body.days === 'number' ? body.days : undefined,
    })

    const stats = await getShopStorageUsage(shopId)
    return NextResponse.json({
      ok: true,
      ...result,
      stats,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to delete files.' },
      { status: 400 },
    )
  }
}
