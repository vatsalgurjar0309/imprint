import { NextResponse, type NextRequest } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export async function PATCH(request: NextRequest) {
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

  const numeric = (key: string) => {
    const val = Number(body[key])
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : null
  }

  const bwSingle = numeric('bwSingle')
  const bwDouble = numeric('bwDouble')
  const colorSingle = numeric('colorSingle')
  const colorDouble = numeric('colorDouble')
  const paperA4 = numeric('paperA4')
  const paperA3 = numeric('paperA3')
  const paperLegal = numeric('paperLegal')
  const staplePerCopy = numeric('staplePerCopy')
  const serviceCharge = numeric('serviceCharge')

  if (
    bwSingle === null ||
    bwDouble === null ||
    colorSingle === null ||
    colorDouble === null ||
    paperA4 === null ||
    paperA3 === null ||
    paperLegal === null ||
    staplePerCopy === null ||
    serviceCharge === null
  ) {
    return NextResponse.json({ error: 'All pricing fields must be 0 or greater.' }, { status: 400 })
  }

  const admin = createSupabaseAdminClient()
  const { error } = await admin
    .from('shop_pricing')
    .update({
      bw_single: bwSingle,
      bw_double: bwDouble,
      color_single: colorSingle,
      color_double: colorDouble,
      paper_a4: paperA4,
      paper_a3: paperA3,
      paper_legal: paperLegal,
      staple_per_copy: staplePerCopy,
      service_charge: serviceCharge,
    })
    .eq('shop_id', auth.ctx.membership.shopId)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
