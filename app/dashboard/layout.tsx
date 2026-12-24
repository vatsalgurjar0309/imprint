import type { Metadata } from 'next'
import { DashboardShell } from '@/components/dashboard/dashboard-shell'
import { SuspendedShopView } from '@/components/dashboard/suspended-shop-view'
import { StoreProvider, type InitialTenantData } from '@/components/store-provider'
import { requireShopOwnerPage } from '@/lib/auth/session'
import { DEFAULT_PRICING } from '@/lib/pricing'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Order, OrderStatus, PriceBreakdown } from '@/lib/types'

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

  const supabase = await createSupabaseServerClient()
  const shopId = ctx.membership.shopId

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
        .select('order_id, original_filename, file_size, page_count')
        .eq('shop_id', shopId)
        .is('deleted_at', null),
    ])

  const docByOrderId = new Map<
    string,
    { original_filename: string; file_size: number; page_count: number }
  >()
  for (const doc of docRows ?? []) {
    if (!docByOrderId.has(doc.order_id)) {
      docByOrderId.set(doc.order_id, doc)
    }
  }

  const mappedOrders: Order[] = (orderRows ?? []).map((row) => {
    const firstDoc = docByOrderId.get(row.id)

    const rawBreakdown = (row.price_breakdown ?? {}) as Partial<PriceBreakdown>

    return {
      id: row.order_number,
      shopId: row.shop_id,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      document: {
        name: firstDoc?.original_filename ?? 'Document',
        sizeKb: firstDoc?.file_size ? Math.max(1, Math.round(firstDoc.file_size / 1024)) : 1,
        pages: firstDoc?.page_count ?? row.total_pages,
      },
      preferences: {
        color: row.printing_type,
        sides: row.printing_sides,
        paper: row.paper_size,
        copies: row.copies,
        pageSelection: row.page_selection,
        pageRange: row.page_range,
        selectedPages: row.selected_pages,
        collate: row.collate_pages,
        staple: row.staple,
      },
      breakdown: {
        ratePerSheet: Number(rawBreakdown.ratePerSheet ?? 0),
        paperRate: Number(rawBreakdown.paperRate ?? 0),
        sheetsPerCopy: Number(rawBreakdown.sheetsPerCopy ?? row.selected_pages),
        sheetsTotal: Number(rawBreakdown.sheetsTotal ?? row.selected_pages * row.copies),
        printCost: Number(rawBreakdown.printCost ?? row.estimated_amount),
        paperCost: Number(rawBreakdown.paperCost ?? 0),
        stapleCost: Number(rawBreakdown.stapleCost ?? 0),
        serviceCharge: Number(rawBreakdown.serviceCharge ?? 0),
        total: Number(row.final_amount ?? row.estimated_amount),
      },
      amount: Number(row.final_amount ?? row.estimated_amount),
      status: (row.status === 'cancelled' ? 'rejected' : row.status) as OrderStatus,
      payment: row.payment_status === 'paid' ? 'paid' : 'unpaid',
      priority: row.priority,
      machine: row.machine_name,
      createdAt: new Date(row.created_at).getTime(),
      acceptedAt: row.accepted_at ? new Date(row.accepted_at).getTime() : undefined,
      completedAt: row.completed_at ? new Date(row.completed_at).getTime() : undefined,
      rejectedAt: row.rejected_at ? new Date(row.rejected_at).getTime() : undefined,
      rejectionReason: row.rejection_reason ?? undefined,
    }
  })

  const initialTenant: InitialTenantData = {
    shop: {
      id: ctx.membership.shop.id,
      slug: ctx.membership.shop.slug,
      name: ctx.membership.shop.name,
      address: `${ctx.membership.shop.address}, ${ctx.membership.shop.city}, ${ctx.membership.shop.state} ${ctx.membership.shop.pincode}`,
      phone: ctx.membership.shop.contactNumber,
      hours: ctx.membership.shop.operatingHours,
    },
    pricing: pricingRow
      ? {
          bwSingle: Number(pricingRow.bw_single),
          bwDouble: Number(pricingRow.bw_double),
          colorSingle: Number(pricingRow.color_single),
          colorDouble: Number(pricingRow.color_double),
          paperA4: Number(pricingRow.paper_a4),
          paperA3: Number(pricingRow.paper_a3),
          paperLegal: Number(pricingRow.paper_legal),
          staplePerCopy: Number(pricingRow.staple_per_copy),
          serviceCharge: Number(pricingRow.service_charge),
        }
      : DEFAULT_PRICING,
    settings: {
      acceptingOrders: settingsRow?.accepting_orders ?? true,
      stapleSupported: settingsRow?.staple_supported ?? true,
      retentionDays: (settingsRow?.retention_days ?? 7) as 0 | 1 | 3 | 5 | 7,
    },
    orders: mappedOrders,
  }

  return (
    <StoreProvider initialTenant={initialTenant}>
      <DashboardShell ownerName={ctx.fullName} ownerEmail={ctx.email}>
        {children}
      </DashboardShell>
    </StoreProvider>
  )
}
