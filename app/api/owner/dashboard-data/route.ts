import { NextResponse } from 'next/server'
import { requireActiveShopApi } from '@/lib/auth/session'
import { mapOrderRows, mapPricingRow, mapSettingsRow } from '@/lib/shops/mappers'
import { purgeShopOrderDocuments } from '@/lib/storage/cleanup'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

export async function GET() {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const shopId = auth.ctx.membership.shopId
  const central = createSupabaseAdminClient()
  const shopDb = await getShopDataClient(shopId)

  // Opportunistically purge expired documents in this shop's Supabase
  try {
    await purgeShopOrderDocuments({ admin: shopDb.client, shopId, mode: 'expired' })
  } catch {
    // Non-fatal
  }

  const [{ data: pricingRow }, { data: settingsRow }, { data: orderRows }, { data: docRows }] =
    await Promise.all([
      central.from('shop_pricing').select('*').eq('shop_id', shopId).maybeSingle(),
      central.from('shop_settings').select('*').eq('shop_id', shopId).maybeSingle(),
      shopDb.client
        .from('orders')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(200),
      shopDb.client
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
    settings: mapSettingsRow(settingsRow, { includeCounterPin: true }),
    orders: mapOrderRows(orderRows ?? [], docRows ?? []),
  })
}
