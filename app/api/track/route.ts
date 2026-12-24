import { NextResponse, type NextRequest } from 'next/server'
import { normalizePhone } from '@/lib/format'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { OrderStatus, PriceBreakdown } from '@/lib/types'

/**
 * Public order tracking lookup requiring BOTH order ID and matching 10-digit mobile number.
 * Returns only sanitized status and shop display metadata (never exposes document URLs).
 */
export async function GET(request: NextRequest) {
  const orderNumber = String(request.nextUrl.searchParams.get('order') ?? '')
    .trim()
    .toUpperCase()
  const phone = normalizePhone(String(request.nextUrl.searchParams.get('phone') ?? ''))

  if (!orderNumber || phone.length !== 10) {
    return NextResponse.json(
      { error: 'Enter both your order ID and 10-digit mobile number.' },
      { status: 400 },
    )
  }

  const admin = createSupabaseAdminClient()
  const { data: orderRow, error } = await admin
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .eq('customer_phone', phone)
    .maybeSingle()

  if (error || !orderRow) {
    return NextResponse.json(
      { error: 'No matching order found for that order ID and mobile number.' },
      { status: 404 },
    )
  }

  const [{ data: shopRow }, { data: docRow }] = await Promise.all([
    admin
      .from('shops')
      .select('id, name, slug, address, city, state, pincode, contact_number, operating_hours')
      .eq('id', orderRow.shop_id)
      .maybeSingle(),
    admin
      .from('order_documents')
      .select('original_filename, file_size, page_count')
      .eq('order_id', orderRow.id)
      .limit(1)
      .maybeSingle(),
  ])

  const rawBreakdown = (orderRow.price_breakdown ?? {}) as Partial<PriceBreakdown>

  return NextResponse.json({
    order: {
      id: orderRow.order_number,
      shopId: orderRow.shop_id,
      customerName: orderRow.customer_name,
      customerPhone: orderRow.customer_phone,
      document: {
        name: docRow?.original_filename ?? 'Uploaded document',
        sizeKb: docRow?.file_size ? Math.max(1, Math.round(docRow.file_size / 1024)) : 1,
        pages: docRow?.page_count ?? orderRow.total_pages,
      },
      preferences: {
        color: orderRow.printing_type,
        sides: orderRow.printing_sides,
        paper: orderRow.paper_size,
        copies: orderRow.copies,
        pageSelection: orderRow.page_selection,
        pageRange: orderRow.page_range,
        selectedPages: orderRow.selected_pages,
        collate: orderRow.collate_pages,
        staple: orderRow.staple,
      },
      breakdown: {
        ratePerSheet: Number(rawBreakdown.ratePerSheet ?? 0),
        paperRate: Number(rawBreakdown.paperRate ?? 0),
        sheetsPerCopy: Number(rawBreakdown.sheetsPerCopy ?? orderRow.selected_pages),
        sheetsTotal: Number(rawBreakdown.sheetsTotal ?? orderRow.selected_pages * orderRow.copies),
        printCost: Number(rawBreakdown.printCost ?? orderRow.estimated_amount),
        paperCost: Number(rawBreakdown.paperCost ?? 0),
        stapleCost: Number(rawBreakdown.stapleCost ?? 0),
        serviceCharge: Number(rawBreakdown.serviceCharge ?? 0),
        total: Number(orderRow.final_amount ?? orderRow.estimated_amount),
      },
      amount: Number(orderRow.final_amount ?? orderRow.estimated_amount),
      status: (orderRow.status === 'cancelled' ? 'rejected' : orderRow.status) as OrderStatus,
      payment: orderRow.payment_status === 'paid' ? 'paid' : 'unpaid',
      priority: orderRow.priority,
      machine: orderRow.machine_name,
      createdAt: new Date(orderRow.created_at).getTime(),
      acceptedAt: orderRow.accepted_at ? new Date(orderRow.accepted_at).getTime() : undefined,
      completedAt: orderRow.completed_at ? new Date(orderRow.completed_at).getTime() : undefined,
      rejectedAt: orderRow.rejected_at ? new Date(orderRow.rejected_at).getTime() : undefined,
      rejectionReason: orderRow.rejection_reason ?? undefined,
    },
    shop: shopRow
      ? {
          id: shopRow.id,
          slug: shopRow.slug,
          name: shopRow.name,
          address: [shopRow.address, shopRow.city, `${shopRow.state} ${shopRow.pincode}`.trim()]
            .filter(Boolean)
            .join(', '),
          phone: shopRow.contact_number,
          hours: shopRow.operating_hours,
        }
      : null,
  })
}
