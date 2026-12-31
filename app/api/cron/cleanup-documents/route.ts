import { NextResponse, type NextRequest } from 'next/server'
import { purgeShopOrderDocuments } from '@/lib/storage/cleanup'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

/**
 * Scheduled cleanup endpoint across ALL active shops (central + dedicated shop DBs).
 * Protected by CRON_SECRET bearer header.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    const authHeader = request.headers.get('authorization')
    if (authHeader !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  } else if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured.' },
      { status: 503 },
    )
  }

  const central = createSupabaseAdminClient()
  const { data: shops, error } = await central
    .from('shops')
    .select('id')
    .neq('status', 'deleted')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  let deletedCount = 0
  let freedBytes = 0
  let failedCount = 0

  for (const s of shops ?? []) {
    try {
      const shopDb = await getShopDataClient(s.id)
      const res = await purgeShopOrderDocuments({
        admin: shopDb.client,
        shopId: s.id,
        mode: 'expired',
      })
      deletedCount += res.deletedCount
      freedBytes += res.freedBytes
      failedCount += res.failedCount
    } catch {
      failedCount += 1
    }
  }

  return NextResponse.json({
    ok: true,
    shopsChecked: (shops ?? []).length,
    deletedCount,
    freedBytes,
    failedCount,
  })
}
