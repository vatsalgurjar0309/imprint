import { NextResponse, type NextRequest } from 'next/server'
import { permanentlyDeleteOrderDocuments } from '@/lib/storage/cleanup'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

/**
 * Scheduled cleanup endpoint for permanently removing expired `order-documents`.
 * Protected by CRON_SECRET bearer header (used by Vercel Cron / Supabase Cron).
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

  const admin = createSupabaseAdminClient()
  const nowIso = new Date().toISOString()

  const { data: expiredDocs, error } = await admin
    .from('order_documents')
    .select('id, order_id, storage_path, file_size')
    .is('deleted_at', null)
    .not('deletion_scheduled_at', 'is', null)
    .lte('deletion_scheduled_at', nowIso)
    .order('deletion_scheduled_at', { ascending: true })
    .limit(500)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const result = await permanentlyDeleteOrderDocuments(admin, expiredDocs ?? [])
  return NextResponse.json({ ok: true, ...result })
}
