import { NextResponse, type NextRequest } from 'next/server'
import { requireSuperAdminApi } from '@/lib/auth/session'
import { testShopDatabaseConnection } from '@/lib/supabase/tenant-db'

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdminApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: { supabaseUrl?: string; serviceRoleKey?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const result = await testShopDatabaseConnection(
    String(body.supabaseUrl ?? ''),
    String(body.serviceRoleKey ?? ''),
  )

  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
