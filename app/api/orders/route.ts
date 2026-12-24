import crypto from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { PDFDocument } from 'pdf-lib'
import {
  buildCustomerSessionCookieOptions,
  CUSTOMER_SESSION_TTL_MS,
  encodeCustomerSessionToken,
  getCustomerSession,
} from '@/lib/auth/customer-session'
import {
  estimatePages,
  fileExtension,
  isImageFile,
  isSupportedFile,
} from '@/lib/documents'
import { normalizePhone } from '@/lib/format'
import { calculatePrice, DEFAULT_PRICING, parsePageRange } from '@/lib/pricing'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/lib/supabase/database.types'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type {
  ColorMode,
  PaperSize,
  PrintDocument,
  PrintPreferences,
  SidesMode,
} from '@/lib/types'

const MAX_FILES_PER_ORDER = 10
const MAX_FILE_BYTES = 50 * 1024 * 1024
const MAX_TOTAL_ORDER_BYTES = 100 * 1024 * 1024
const SMS_OTP_ENABLED = process.env.NEXT_PUBLIC_SMS_OTP_ENABLED === 'true'

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

interface ParsedUploadFile {
  name: string
  size: number
  sizeKb: number
  ext: string
  mimeType: string
  buffer: Buffer
  pages: number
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
  const pageCountsRaw = String(formData.get('pageCounts') ?? '[]')

  const multiEntries = formData
    .getAll('files')
    .filter((entry): entry is File => entry instanceof File && entry.size > 0)
  const singleEntry = formData.get('file')
  const uploadedFiles =
    multiEntries.length > 0
      ? multiEntries
      : singleEntry instanceof File && singleEntry.size > 0
        ? [singleEntry]
        : []

  if (customerName.length < 2) {
    return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 })
  }
  if (customerPhone.length !== 10) {
    return NextResponse.json(
      { error: 'Enter a valid 10-digit mobile number.' },
      { status: 400 },
    )
  }

  // Enforce authenticated customer session consistency
  const existingSession = await getCustomerSession()
  if (existingSession && existingSession.phone !== customerPhone) {
    return NextResponse.json(
      {
        error:
          'Your signed-in mobile number does not match this order. Sign out or switch number first.',
      },
      { status: 403 },
    )
  }

  if (uploadedFiles.length === 0) {
    return NextResponse.json(
      { error: 'Please upload at least one valid document file before submitting.' },
      { status: 400 },
    )
  }
  if (uploadedFiles.length > MAX_FILES_PER_ORDER) {
    return NextResponse.json(
      { error: `You can upload at most ${MAX_FILES_PER_ORDER} files per order.` },
      { status: 400 },
    )
  }

  let totalBytes = 0
  for (const file of uploadedFiles) {
    if (!isSupportedFile(file.name)) {
      return NextResponse.json(
        {
          error: `Unsupported file type (${file.name}). Upload PDF, DOC, DOCX, JPG, or PNG files.`,
        },
        { status: 400 },
      )
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: `${file.name} exceeds the 50 MB per-file limit.` },
        { status: 400 },
      )
    }
    totalBytes += file.size
  }

  if (totalBytes > MAX_TOTAL_ORDER_BYTES) {
    return NextResponse.json(
      { error: 'Combined file size for a single order cannot exceed 100 MB.' },
      { status: 400 },
    )
  }

  let parsedPrefs: Partial<PrintPreferences>
  try {
    parsedPrefs = JSON.parse(prefsRaw) as Partial<PrintPreferences>
  } catch {
    return NextResponse.json({ error: 'Invalid printing preferences.' }, { status: 400 })
  }

  let clientPageHints: number[] = []
  try {
    const rawHints = JSON.parse(pageCountsRaw)
    if (Array.isArray(rawHints)) {
      clientPageHints = rawHints.map((n) => Math.max(1, Math.round(Number(n) || 1)))
    }
  } catch {
    clientPageHints = []
  }

  const admin = createSupabaseAdminClient()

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

  const fallbackSingleCount = Math.max(1, Number(formData.get('pageCount') ?? 1) || 1)
  const parsedFiles: ParsedUploadFile[] = []

  for (let i = 0; i < uploadedFiles.length; i += 1) {
    const uploaded = uploadedFiles[i]
    const ext = fileExtension(uploaded.name)
    const sizeKb = Math.max(1, Math.round(uploaded.size / 1024))
    const mimeType = uploaded.type || MIME_BY_EXT[ext] || 'application/octet-stream'
    const buffer = Buffer.from(await uploaded.arrayBuffer())

    let pages =
      clientPageHints[i] ??
      (uploadedFiles.length === 1
        ? fallbackSingleCount
        : estimatePages(uploaded.name, sizeKb))

    if (isImageFile(uploaded.name)) {
      pages = 1
    } else if (ext === 'pdf') {
      try {
        const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true })
        const count = pdf.getPageCount()
        if (count > 0) pages = count
      } catch {
        // retain fallback
      }
    }

    parsedFiles.push({
      name: uploaded.name,
      size: uploaded.size,
      sizeKb,
      ext,
      mimeType,
      buffer,
      pages,
    })
  }

  const totalPages = parsedFiles.reduce((sum, f) => sum + f.pages, 0)
  const color: ColorMode = parsedPrefs.color === 'color' ? 'color' : 'bw'
  const sides: SidesMode = parsedPrefs.sides === 'double' ? 'double' : 'single'
  const paper: PaperSize =
    parsedPrefs.paper === 'a3' || parsedPrefs.paper === 'legal' ? parsedPrefs.paper : 'a4'
  const copies = Math.min(100, Math.max(1, Math.round(Number(parsedPrefs.copies ?? 1) || 1)))
  const pageSelection = parsedPrefs.pageSelection === 'custom' ? 'custom' : 'all'
  const pageRange =
    typeof parsedPrefs.pageRange === 'string' ? parsedPrefs.pageRange.slice(0, 60) : ''
  const selectedPages =
    pageSelection === 'custom'
      ? parsePageRange(totalPages, pageRange).length
      : totalPages

  if (selectedPages <= 0) {
    return NextResponse.json(
      { error: 'Invalid custom page range for the uploaded documents.' },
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

  let authUserId: string | null = null
  let phoneVerified = existingSession?.phoneVerified ?? false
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
    // ignore
  }

  if (SMS_OTP_ENABLED && !phoneVerified) {
    return NextResponse.json(
      { error: 'Please verify your mobile number via OTP before submitting.' },
      { status: 401 },
    )
  }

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

  const uploadedPaths: string[] = []
  const docInserts: {
    order_id: string
    shop_id: string
    storage_path: string
    original_filename: string
    file_size: number
    mime_type: string
    page_count: number
    deletion_status: 'active'
  }[] = []

  for (const file of parsedFiles) {
    const storagePath = `${shop.id}/${orderRow.id}/${crypto.randomUUID()}.${file.ext || 'bin'}`
    const { error: uploadErr } = await admin.storage
      .from('order-documents')
      .upload(storagePath, file.buffer, {
        contentType: file.mimeType,
        upsert: false,
      })

    if (uploadErr) {
      if (uploadedPaths.length > 0) {
        await admin.storage.from('order-documents').remove(uploadedPaths)
      }
      await admin.from('orders').delete().eq('id', orderRow.id)
      return NextResponse.json(
        { error: `Failed to store ${file.name}: ${uploadErr.message}` },
        { status: 500 },
      )
    }

    uploadedPaths.push(storagePath)
    docInserts.push({
      order_id: orderRow.id,
      shop_id: shop.id,
      storage_path: storagePath,
      original_filename: file.name,
      file_size: file.size,
      mime_type: file.mimeType,
      page_count: file.pages,
      deletion_status: 'active',
    })
  }

  const { data: insertedDocs } = await admin
    .from('order_documents')
    .insert(docInserts)
    .select('id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at')

  const summaryName =
    parsedFiles.length > 1
      ? `${parsedFiles[0].name} (+${parsedFiles.length - 1} more)`
      : parsedFiles[0].name
  const totalSizeKb = parsedFiles.reduce((sum, f) => sum + f.sizeKb, 0)

  await Promise.all([
    admin.from('order_items').insert({
      order_id: orderRow.id,
      shop_id: shop.id,
      item_type: 'print_job',
      description: `${summaryName} (${selectedPages}p × ${copies})`,
      quantity: copies,
      unit_price: breakdown.ratePerSheet,
      total_price: breakdown.total,
      metadata: {
        color,
        sides,
        paper,
        staple,
        collate,
        fileCount: parsedFiles.length,
      } as unknown as Json,
    }),
    admin.from('order_status_history').insert({
      order_id: orderRow.id,
      shop_id: shop.id,
      from_status: null,
      to_status: 'new',
      changed_by: authUserId,
      note: `Order submitted via public QR page (${parsedFiles.length} ${
        parsedFiles.length === 1 ? 'file' : 'files'
      })`,
    }),
    admin.from('notifications').insert({
      shop_id: shop.id,
      order_id: orderRow.id,
      audience: 'shop_owner',
      channel: 'in_app',
      title: `New order ${orderRow.order_number}`,
      body: `${customerName} uploaded ${summaryName} (${selectedPages} pages, ${copies} copies)`,
    }),
  ])

  const responseDocuments: PrintDocument[] = (insertedDocs ?? []).map((d) => ({
    id: d.id,
    name: d.original_filename,
    sizeKb: Math.max(1, Math.round(d.file_size / 1024)),
    pages: d.page_count,
    deletedAt: d.deleted_at,
    deletionScheduledAt: d.deletion_scheduled_at,
  }))

  const response = NextResponse.json(
    {
      order: {
        id: orderRow.order_number,
        shopId: shop.id,
        customerName: orderRow.customer_name,
        customerPhone: orderRow.customer_phone,
        document: {
          id: responseDocuments[0]?.id,
          name: summaryName,
          sizeKb: totalSizeKb,
          pages: totalPages,
        },
        documents: responseDocuments,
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

  // Issue/refresh customer session cookie so they can track & manage orders
  if (!existingSession) {
    const token = encodeCustomerSessionToken({
      customerId,
      phone: customerPhone,
      name: customerName,
      phoneVerified,
      exp: Date.now() + CUSTOMER_SESSION_TTL_MS,
    })
    const cookieOpts = buildCustomerSessionCookieOptions()
    response.cookies.set(cookieOpts.name, token, cookieOpts)
  }

  return response
}
