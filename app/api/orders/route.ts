import crypto from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { PDFDocument } from 'pdf-lib'
import { fileExtension, isImageFile, isSupportedFile } from '@/lib/documents'
import { normalizePhone } from '@/lib/format'
import { calculatePrice, DEFAULT_PRICING, parsePageRange } from '@/lib/pricing'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/lib/supabase/database.types'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ColorMode, PaperSize, PrintPreferences, SidesMode } from '@/lib/types'

const MAX_FILE_BYTES = 50 * 1024 * 1024

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

export async function POST(request: NextRequest) {
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid multipart order submission.' }, { status: 400 })
  }

  const shopIdRaw = String(formData.get('shopId') ?? '').trim()
  const shopSlugRaw = String(formData.get('shopSlug') ?? '').trim().toLowerCase()
  const customerName = String(formData.get('customerName') ?? '').trim()
  const customerPhone = normalizePhone(String(formData.get('customerPhone') ?? ''))
  const prefsRaw = String(formData.get('preferences') ?? '{}')
  const fileEntry = formData.get('file')

  if (customerName.length < 2) {
    return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 })
  }
  if (customerPhone.length !== 10) {
    return NextResponse.json(
      { error: 'Enter a valid 10-digit mobile number.' },
      { status: 400 },
    )
  }
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return NextResponse.json(
      { error: 'Please upload a valid document file before submitting.' },
      { status: 400 },
    )
  }
  if (!isSupportedFile(fileEntry.name)) {
    return NextResponse.json(
      { error: 'Unsupported file type. Upload a PDF, DOC, DOCX, JPG, or PNG.' },
      { status: 400 },
    )
  }
  if (fileEntry.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: 'File exceeds the 50 MB size limit.' },
      { status: 400 },
    )
  }

  let parsedPrefs: Partial<PrintPreferences>
  try {
    parsedPrefs = JSON.parse(prefsRaw) as Partial<PrintPreferences>
  } catch {
    return NextResponse.json({ error: 'Invalid printing preferences.' }, { status: 400 })
  }

  const admin = createSupabaseAdminClient()

  // Resolve target shop cleanly from shopId or shopSlug
  const shopQuery = shopIdRaw
    ? admin.from('shops').select('*').eq('id', shopIdRaw).maybeSingle()
    : admin.from('shops').select('*').eq('slug', shopSlugRaw).maybeSingle()

  const { data: shop, error: shopErr } = await shopQuery
  if (shopErr || !shop || shop.status === 'deleted') {
    return NextResponse.json({ error: 'Print shop not found.' }, { status: 404 })
  }
  if (shop.status !== 'active') {
    return NextResponse.json(
      { error: 'This shop is currently suspended and cannot accept new orders.' },
      { status: 403 },
    )
  }

  const [{ data: settingsRow }, { data: pricingRow }] = await Promise.all([
    admin.from('shop_settings').select('*').eq('shop_id', shop.id).maybeSingle(),
    admin.from('shop_pricing').select('*').eq('shop_id', shop.id).maybeSingle(),
  ])

  const acceptingOrders = settingsRow?.accepting_orders ?? true
  const stapleSupported = settingsRow?.staple_supported ?? true

  if (!acceptingOrders) {
    return NextResponse.json(
      { error: 'This shop is currently closed and not accepting new orders.' },
      { status: 403 },
    )
  }

  // Authoritative page count from uploaded bytes
  const ext = fileExtension(fileEntry.name)
  const fileBuffer = Buffer.from(await fileEntry.arrayBuffer())
  let totalPages = Math.max(1, Number(formData.get('pageCount') ?? 1) || 1)

  if (isImageFile(fileEntry.name)) {
    totalPages = 1
  } else if (ext === 'pdf') {
    try {
      const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true })
      const count = pdf.getPageCount()
      if (count > 0) totalPages = count
    } catch {
      // Keep client fallback if unreadable
    }
  }

  const color: ColorMode = parsedPrefs.color === 'color' ? 'color' : 'bw'
  const sides: SidesMode = parsedPrefs.sides === 'double' ? 'double' : 'single'
  const paper: PaperSize =
    parsedPrefs.paper === 'a3' || parsedPrefs.paper === 'legal' ? parsedPrefs.paper : 'a4'
  const copies = Math.min(100, Math.max(1, Math.round(Number(parsedPrefs.copies ?? 1) || 1)))
  const pageSelection = parsedPrefs.pageSelection === 'custom' ? 'custom' : 'all'
  const pageRange = typeof parsedPrefs.pageRange === 'string' ? parsedPrefs.pageRange.slice(0, 60) : ''
  const selectedPages =
    pageSelection === 'custom'
      ? parsePageRange(totalPages, pageRange).length
      : totalPages

  if (selectedPages <= 0) {
    return NextResponse.json(
      { error: 'Invalid custom page range for this document.' },
      { status: 400 },
    )
  }

  const collate = Boolean(parsedPrefs.collate) && copies > 1
  const staple = Boolean(parsedPrefs.staple) && stapleSupported

  const pricing = pricingRow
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
    : DEFAULT_PRICING

  const breakdown = calculatePrice(
    {
      pages: selectedPages,
      copies,
      color,
      sides,
      paper,
      staple,
    },
    pricing,
    { stapleSupported },
  )

  // Check if customer has an active verified Supabase Phone Auth session
  let authUserId: string | null = null
  let phoneVerified = false
  try {
    const supabase = await createSupabaseServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user?.phone && normalizePhone(user.phone) === customerPhone) {
      authUserId = user.id
      phoneVerified = true
    }
  } catch {
    // Public order without persistent auth session
  }

  // Upsert customer by phone_number
  const { data: existingCustomer } = await admin
    .from('customers')
    .select('id, user_id, phone_verified')
    .eq('phone_number', customerPhone)
    .maybeSingle()

  let customerId: string
  if (existingCustomer) {
    customerId = existingCustomer.id
    await admin
      .from('customers')
      .update({
        full_name: customerName,
        ...(authUserId && !existingCustomer.user_id ? { user_id: authUserId } : {}),
        ...(phoneVerified && !existingCustomer.phone_verified
          ? { phone_verified: true, verified_at: new Date().toISOString() }
          : {}),
      })
      .eq('id', customerId)
  } else {
    const { data: insertedCustomer, error: custErr } = await admin
      .from('customers')
      .insert({
        user_id: authUserId,
        full_name: customerName,
        phone_number: customerPhone,
        phone_verified: phoneVerified,
        verified_at: phoneVerified ? new Date().toISOString() : null,
      })
      .select('id')
      .single()

    if (custErr || !insertedCustomer) {
      return NextResponse.json(
        { error: custErr?.message || 'Unable to register customer details.' },
        { status: 500 },
      )
    }
    customerId = insertedCustomer.id
  }

  // Create order record
  const { data: orderRow, error: orderErr } = await admin
    .from('orders')
    .insert({
      shop_id: shop.id,
      customer_id: customerId,
      customer_name: customerName,
      customer_phone: customerPhone,
      total_pages: totalPages,
      copies,
      printing_type: color,
      printing_sides: sides,
      paper_size: paper,
      page_selection: pageSelection,
      page_range: pageRange,
      selected_pages: selectedPages,
      collate_pages: collate,
      staple,
      price_breakdown: breakdown as unknown as Json,
      estimated_amount: breakdown.total,
      status: 'new',
      payment_status: 'unpaid',
      priority: 'normal',
    })
    .select('*')
    .single()

  if (orderErr || !orderRow) {
    return NextResponse.json(
      { error: orderErr?.message || 'Failed to save order.' },
      { status: 500 },
    )
  }

  const mimeType = fileEntry.type || MIME_BY_EXT[ext] || 'application/octet-stream'
  const storagePath = `${shop.id}/${orderRow.id}/${crypto.randomUUID()}.${ext || 'bin'}`

  const { error: uploadErr } = await admin.storage
    .from('order-documents')
    .upload(storagePath, fileBuffer, {
      contentType: mimeType,
      upsert: false,
    })

  if (uploadErr) {
    await admin.from('orders').delete().eq('id', orderRow.id)
    return NextResponse.json(
      { error: `Failed to store document: ${uploadErr.message}` },
      { status: 500 },
    )
  }

  // Record document, line item, status history, and shopkeeper notification in parallel
  const sizeKb = Math.max(1, Math.round(fileEntry.size / 1024))
  await Promise.all([
    admin.from('order_documents').insert({
      order_id: orderRow.id,
      shop_id: shop.id,
      storage_path: storagePath,
      original_filename: fileEntry.name,
      file_size: fileEntry.size,
      mime_type: mimeType,
      page_count: totalPages,
      deletion_status: 'active',
    }),
    admin.from('order_items').insert({
      order_id: orderRow.id,
      shop_id: shop.id,
      item_type: 'print_job',
      description: `${fileEntry.name} (${selectedPages}p × ${copies})`,
      quantity: copies,
      unit_price: breakdown.ratePerSheet,
      total_price: breakdown.total,
      metadata: { color, sides, paper, staple, collate } as unknown as Json,
    }),
    admin.from('order_status_history').insert({
      order_id: orderRow.id,
      shop_id: shop.id,
      from_status: null,
      to_status: 'new',
      changed_by: authUserId,
      note: 'Order submitted via public QR page',
    }),
    admin.from('notifications').insert({
      shop_id: shop.id,
      order_id: orderRow.id,
      audience: 'shop_owner',
      channel: 'in_app',
      title: `New order ${orderRow.order_number}`,
      body: `${customerName} uploaded ${fileEntry.name} (${selectedPages} pages, ${copies} copies)`,
    }),
  ])

  return NextResponse.json(
    {
      order: {
        id: orderRow.order_number,
        shopId: shop.id,
        customerName: orderRow.customer_name,
        customerPhone: orderRow.customer_phone,
        document: {
          name: fileEntry.name,
          sizeKb,
          pages: totalPages,
        },
        preferences: {
          color,
          sides,
          paper,
          copies,
          pageSelection,
          pageRange,
          selectedPages,
          collate,
          staple,
        },
        breakdown,
        amount: breakdown.total,
        status: 'new',
        payment: 'unpaid',
        priority: 'normal',
        machine: null,
        createdAt: new Date(orderRow.created_at).getTime(),
      },
      phoneVerified,
    },
    { status: 201 },
  )
}
