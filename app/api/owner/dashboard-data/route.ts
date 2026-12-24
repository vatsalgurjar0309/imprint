import { NextResponse } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { mapOrderRows, mapPricingRow, mapSettingsRow } from '@/lib/shops/mappers'
import { purgeShopOrderDocuments } from '@/lib/storage/cleanup'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function GET() {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const supabase = await createSupabaseServerClient()
  const shopId = auth.ctx.membership.shopId

  // Opportunistically purge expired documents for this shop
  try {
    const admin = createSupabaseAdminClient()
    await purgeShopOrderDocuments({ admin, shopId, mode: 'expired' })
  } catch {
    // Non-fatal if background purge fails
  }

  const [{ data: pricingRow }, { data: settingsRow }, { data: orderRows }, { data: docRows }] =
    await Promise.all([
      supabase.from('shop_pricing').select('*').eq('shop_id', shopId).maybeSingle(),
      supabase.from('shop_settings').select('*').eq('shop_id', shopId).maybeSingle(),
      supabase
        .from('orders')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('order_documents')
        .select('id, order_id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: true }),
    ])

  const shopMeta = auth.ctx.membership.shop
  return NextResponse.json({
    shop: {
      id: shopMeta.id,
      slug: shopMeta.slug,
      name: shopMeta.name,
      address: `${shopMeta.address}, ${shopMeta.city}, ${shopMeta.state} ${shopMeta.pincode}`,
      phone: shopMeta.contactNumber,
      hours: shopMeta.operatingHours,
    },
    pricing: mapPricingRow(pricingRow),
    settings: mapSettingsRow(settingsRow),
    orders: mapOrderRows(orderRows ?? [], docRows ?? []),
  })
}
