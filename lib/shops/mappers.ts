import type { Database } from '@/lib/supabase/database.types'
import { DEFAULT_PRICING } from '@/lib/pricing'
import type {
  Order,
  OrderStatus,
  PriceBreakdown,
  Pricing,
  PrintDocument,
  RetentionDays,
  ShopSettings,
} from '@/lib/types'

type OrderRow = Database['public']['Tables']['orders']['Row']
type PricingRow = Database['public']['Tables']['shop_pricing']['Row']
type SettingsRow = Database['public']['Tables']['shop_settings']['Row']

export interface OrderDocumentSummary {
  id?: string
  order_id: string
  original_filename: string
  file_size: number
  page_count: number
  deleted_at?: string | null
  deletion_scheduled_at?: string | null
}

export function mapPricingRow(row: PricingRow | null): Pricing {
  if (!row) return DEFAULT_PRICING
  return {
    bwSingle: Number(row.bw_single),
    bwDouble: Number(row.bw_double),
    colorSingle: Number(row.color_single),
    colorDouble: Number(row.color_double),
    paperA4: Number(row.paper_a4),
    paperA3: Number(row.paper_a3),
    paperLegal: Number(row.paper_legal),
    staplePerCopy: Number(row.staple_per_copy),
    serviceCharge: Number(row.service_charge),
  }
}

export function mapSettingsRow(
  row: SettingsRow | null,
  options: { includeCounterPin?: boolean } = {},
): ShopSettings {
  const extended = row as
    | (SettingsRow & {
        max_file_size_mb?: number
        max_files_per_order?: number
        storage_quota_mb?: number
        require_presence_check?: boolean
        shop_latitude?: number | null
        shop_longitude?: number | null
        presence_radius_meters?: number
        counter_pin?: string
      })
    | null

  return {
    acceptingOrders: row?.accepting_orders ?? true,
    stapleSupported: row?.staple_supported ?? true,
    retentionDays: (row?.retention_days ?? 7) as RetentionDays,
    maxFileSizeMb: Number(extended?.max_file_size_mb ?? 50),
    maxFilesPerOrder: Number(extended?.max_files_per_order ?? 10),
    storageQuotaMb: Number(extended?.storage_quota_mb ?? 1024),
    requirePresenceCheck: Boolean(extended?.require_presence_check ?? false),
    shopLatitude:
      typeof extended?.shop_latitude === 'number' ? extended.shop_latitude : null,
    shopLongitude:
      typeof extended?.shop_longitude === 'number' ? extended.shop_longitude : null,
    presenceRadiusMeters: Number(extended?.presence_radius_meters ?? 200),
    ...(options.includeCounterPin && extended?.counter_pin
      ? { counterPin: extended.counter_pin }
      : {}),
  }
}

export function mapOrderRows(
  orderRows: OrderRow[],
  docRows: OrderDocumentSummary[],
): Order[] {
  const docsByOrderId = new Map<string, OrderDocumentSummary[]>()
  for (const doc of docRows) {
    const existing = docsByOrderId.get(doc.order_id)
    if (existing) {
      existing.push(doc)
    } else {
      docsByOrderId.set(doc.order_id, [doc])
    }
  }

  return orderRows.map((row) => {
    const docs = docsByOrderId.get(row.id) ?? []
    const mappedDocs: PrintDocument[] = docs.map((d) => ({
      id: d.id,
      name: d.original_filename,
      sizeKb: Math.max(1, Math.round(d.file_size / 1024)),
      pages: d.page_count,
      deletedAt: d.deleted_at ?? null,
      deletionScheduledAt: d.deletion_scheduled_at ?? null,
    }))

    const firstDoc = mappedDocs[0]
    const totalSizeKb = mappedDocs.reduce((sum, d) => sum + d.sizeKb, 0)
    const summaryName =
      mappedDocs.length > 1
        ? `${firstDoc.name} (+${mappedDocs.length - 1} more)`
        : (firstDoc?.name ?? 'Document')

    const rawBreakdown = (row.price_breakdown ?? {}) as Partial<PriceBreakdown>

    return {
      id: row.order_number,
      shopId: row.shop_id,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      document: {
        id: firstDoc?.id,
        name: summaryName,
        sizeKb: Math.max(1, totalSizeKb || 1),
        pages: row.total_pages,
        deletedAt:
          mappedDocs.length > 0 && mappedDocs.every((d) => Boolean(d.deletedAt))
            ? mappedDocs[0]?.deletedAt ?? null
            : null,
        deletionScheduledAt: firstDoc?.deletionScheduledAt ?? null,
      },
      documents: mappedDocs,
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
}
