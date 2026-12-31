import type { Metadata } from 'next'
import { DashboardShell } from '@/components/dashboard/dashboard-shell'
import { SuspendedShopView } from '@/components/dashboard/suspended-shop-view'
import { StoreProvider, type InitialTenantData } from '@/components/store-provider'
import { requireShopOwnerPage } from '@/lib/auth/session'
import { mapOrderRows, mapPricingRow, mapSettingsRow } from '@/lib/shops/mappers'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

export const metadata: Metadata = {
  title: 'Shop dashboard',
  description: 'Manage printing orders, the print queue and pricing for your shop.',
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const ctx = await requireShopOwnerPage()

  if (ctx.membership.shop.status === 'suspended') {
    return <SuspendedShopView shopName={ctx.membership.shop.name} />
  }

  const shopId = ctx.membership.shopId
  const central = createSupabaseAdminClient()
  const shopDb = await getShopDataClient(shopId)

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

  const initialTenant: InitialTenantData = {
    shop: {
      id: ctx.membership.shop.id,
      slug: ctx.membership.shop.slug,
      name: ctx.membership.shop.name,
      address: `${ctx.membership.shop.address}, ${ctx.membership.shop.city}, ${ctx.membership.shop.state} ${ctx.membership.shop.pincode}`,
      phone: ctx.membership.shop.contactNumber,
      hours: ctx.membership.shop.operatingHours,
    },
    pricing: mapPricingRow(pricingRow),
    settings: mapSettingsRow(settingsRow, { includeCounterPin: true }),
    orders: mapOrderRows(orderRows ?? [], docRows ?? []),
  }

  return (
    <StoreProvider initialTenant={initialTenant} ownerMode>
      <DashboardShell ownerName={ctx.fullName} ownerEmail={ctx.email}>
        {children}
      </DashboardShell>
    </StoreProvider>
  )
}
