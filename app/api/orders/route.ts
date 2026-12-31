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
import {
  allocateGlobalOrderNumber,
  getShopDataClient,
} from '@/lib/supabase/tenant-db'
import type {
  ColorMode,
  FilePagePreference,
  PaperSize,
  PrintDocument,
  PrintPreferences,
  SidesMode,
} from '@/lib/types'

const SMS_OTP_ENABLED = process.env.NEXT_PUBLIC_SMS_OTP_ENABLED === 'true'

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

interface DirectUploadedDocInput {
  storagePath: string
  originalFilename: string
  fileSize: number
  mimeType?: string
  pageCount: number
}

interface ResolvedOrderFile {
  name: string
  size: number
  sizeKb: number
  ext: string
  mimeType: string
  pages: number
  buffer?: Buffer
  storagePath?: string
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')

  let shopIdRaw = ''
  let shopSlugRaw = ''
  let customerName = ''
  let customerPhone = ''
  let parsedPrefs: Partial<PrintPreferences> = {}
  let directOrderId = ''
  let directDocs: DirectUploadedDocInput[] = []
  let multipartFiles: File[] = []
  let clientPageHints: number[] = []
  let fallbackSingleCount = 1

  if (isJson) {
    let body: Record<string, unknown>
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON order submission.' }, { status: 400 })
    }

    shopIdRaw = typeof body.shopId === 'string' ? body.shopId.trim() : ''
    shopSlugRaw =
      typeof body.shopSlug === 'string' ? body.shopSlug.trim().toLowerCase() : ''
    customerName =
      typeof body.customerName === 'string' ? body.customerName.trim() : ''
    customerPhone = normalizePhone(
      typeof body.customerPhone === 'string' ? body.customerPhone : '',
    )
    directOrderId = typeof body.orderId === 'string' ? body.orderId.trim() : ''
    parsedPrefs = (body.preferences ?? {}) as Partial<PrintPreferences>
    directDocs = Array.isArray(body.uploadedDocs)
      ? (body.uploadedDocs as DirectUploadedDocInput[])
      : []
  } else {
    let formData: FormData
    try {
      formData = await request.formData()
    } catch {
      return NextResponse.json(
        { error: 'Invalid multipart order submission.' },
        { status: 400 },
      )
    }

    shopIdRaw = String(formData.get('shopId') ?? '').trim()
    shopSlugRaw = String(formData.get('shopSlug') ?? '').trim().toLowerCase()
    customerName = String(formData.get('customerName') ?? '').trim()
    customerPhone = normalizePhone(String(formData.get('customerPhone') ?? ''))
    const prefsRaw = String(formData.get('preferences') ?? '{}')
    const pageCountsRaw = String(formData.get('pageCounts') ?? '[]')
    fallbackSingleCount = Math.max(1, Number(formData.get('pageCount') ?? 1) || 1)

    const multiEntries = formData
      .getAll('files')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0)
    const singleEntry = formData.get('file')
    multipartFiles =
      multiEntries.length > 0
        ? multiEntries
        : singleEntry instanceof File && singleEntry.size > 0
          ? [singleEntry]
          : []

    try {
      parsedPrefs = JSON.parse(prefsRaw) as Partial<PrintPreferences>
    } catch {
      return NextResponse.json({ error: 'Invalid printing preferences.' }, { status: 400 })
    }

    try {
      const rawHints = JSON.parse(pageCountsRaw)
      if (Array.isArray(rawHints)) {
        clientPageHints = rawHints.map((n) => Math.max(1, Math.round(Number(n) || 1)))
      }
    } catch {
      clientPageHints = []
    }
  }

  if (customerName.length < 2) {
    return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 })
  }
  if (customerPhone.length !== 10) {
    return NextResponse.json(
      { error: 'Enter a valid 10-digit mobile number.' },
      { status: 400 },
    )
  }

  if ((isJson && directDocs.length === 0) || (!isJson && multipartFiles.length === 0)) {
    return NextResponse.json(
      { error: 'Please upload at least one valid document file before submitting.' },
      { status: 400 },
    )
  }

  const central = createSupabaseAdminClient()
  const shopQuery = shopIdRaw
    ? central.from('shops').select('*').eq('id', shopIdRaw).maybeSingle()
    : central.from('shops').select('*').eq('slug', shopSlugRaw).maybeSingle()

  const [{ data: shop, error: shopErr }, existingSession] = await Promise.all([
    shopQuery,
    getCustomerSession(),
  ])

  if (existingSession && existingSession.phone !== customerPhone) {
    return NextResponse.json(
      {
        error:
          'Your signed-in mobile number does not match this order. Sign out or switch number first.',
      },
      { status: 403 },
    )
  }

  if (shopErr || !shop || shop.status === 'deleted') {
    return NextResponse.json({ error: 'Print shop not found.' }, { status: 404 })
  }
  if (shop.status !== 'active') {
    return NextResponse.json(
      { error: 'This shop is currently suspended and cannot accept new orders.' },
      { status: 403 },
    )
  }

  // Parallel fetch: settings + pricing + dedicated shop DB client + optional OTP user
  const [{ data: settingsRow }, { data: pricingRow }, shopDb, authUser] = await Promise.all([
    central.from('shop_settings').select('*').eq('shop_id', shop.id).maybeSingle(),
    central.from('shop_pricing').select('*').eq('shop_id', shop.id).maybeSingle(),
    getShopDataClient(shop.id),
    (async () => {
      try {
        const supabase = await createSupabaseServerClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()
        return user
      } catch {
        return null
      }
    })(),
  ])

  const acceptingOrders = settingsRow?.accepting_orders ?? true
  const stapleSupported = settingsRow?.staple_supported ?? true

  if (!acceptingOrders) {
    return NextResponse.json(
      { error: 'This shop is currently closed and not accepting new orders.' },
      { status: 403 },
    )
  }

  const extSettings = settingsRow as
    | (typeof settingsRow & {
        max_file_size_mb?: number
        max_files_per_order?: number
        require_presence_check?: boolean
      })
    | null

  if (
    extSettings?.require_presence_check &&
    !existingSession?.presenceShopIds?.includes(shop.id)
  ) {
    return NextResponse.json(
      {
        error:
          'Shop presence verification expired or missing. Please verify your location or Counter Code.',
      },
      { status: 403 },
    )
  }

  const maxFileSizeMb = Math.min(100, Math.max(5, Number(extSettings?.max_file_size_mb ?? 50)))
  const maxFilesPerOrder = Math.min(
    25,
    Math.max(1, Number(extSettings?.max_files_per_order ?? 10)),
  )
  const maxFileBytes = maxFileSizeMb * 1024 * 1024
  const maxTotalBytes = Math.min(500 * 1024 * 1024, maxFileBytes * maxFilesPerOrder)

  const resolvedFiles: ResolvedOrderFile[] = []

  if (isJson) {
    if (!directOrderId || directDocs.length > maxFilesPerOrder) {
      return NextResponse.json(
        { error: `You can upload at most ${maxFilesPerOrder} files per order.` },
        { status: 400 },
      )
    }

    let totalBytes = 0
    for (const d of directDocs) {
      if (
        !d ||
        typeof d.storagePath !== 'string' ||
        !d.storagePath.startsWith(`${shop.id}/${directOrderId}/`)
      ) {
        return NextResponse.json({ error: 'Invalid uploaded document path.' }, { status: 400 })
      }
      if (!d.originalFilename || !isSupportedFile(d.originalFilename)) {
        return NextResponse.json(
          { error: `Unsupported file type (${d?.originalFilename ?? 'unknown'}).` },
          { status: 400 },
        )
      }
      const size = Number(d.fileSize || 0)
      if (!Number.isFinite(size) || size <= 0 || size > maxFileBytes) {
        return NextResponse.json(
          { error: `${d.originalFilename} exceeds the ${maxFileSizeMb} MB per-file limit.` },
          { status: 400 },
        )
      }
      totalBytes += size
      if (totalBytes > maxTotalBytes) {
        return NextResponse.json(
          { error: 'Combined order size exceeds allowed limit.' },
          { status: 400 },
        )
      }

      const ext = fileExtension(d.originalFilename)
      const mimeType = d.mimeType || MIME_BY_EXT[ext] || 'application/octet-stream'
      const pages = isImageFile(d.originalFilename)
        ? 1
        : Math.max(1, Math.round(Number(d.pageCount || 1)))

      resolvedFiles.push({
        name: d.originalFilename,
        size,
        sizeKb: Math.max(1, Math.round(size / 1024)),
        ext,
        mimeType,
        pages,
        storagePath: d.storagePath,
      })
    }
  } else {
    if (multipartFiles.length > maxFilesPerOrder) {
      return NextResponse.json(
        { error: `You can upload at most ${maxFilesPerOrder} files per order.` },
        { status: 400 },
      )
    }

    let totalBytes = 0
    for (let i = 0; i < multipartFiles.length; i += 1) {
      const uploaded = multipartFiles[i]
      if (!isSupportedFile(uploaded.name)) {
        return NextResponse.json(
          {
            error: `Unsupported file type (${uploaded.name}). Upload PDF, DOC, DOCX, JPG, or PNG files.`,
          },
          { status: 400 },
        )
      }
      if (uploaded.size > maxFileBytes) {
        return NextResponse.json(
          { error: `${uploaded.name} exceeds the ${maxFileSizeMb} MB per-file limit.` },
          { status: 400 },
        )
      }
      totalBytes += uploaded.size
      if (totalBytes > maxTotalBytes) {
        return NextResponse.json(
          { error: 'Combined file size for a single order exceeds allowed limit.' },
          { status: 400 },
        )
      }

      const ext = fileExtension(uploaded.name)
      const sizeKb = Math.max(1, Math.round(uploaded.size / 1024))
      const mimeType = uploaded.type || MIME_BY_EXT[ext] || 'application/octet-stream'
      const buffer = Buffer.from(await uploaded.arrayBuffer())

      let pages =
        clientPageHints[i] ??
        (multipartFiles.length === 1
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

      resolvedFiles.push({
        name: uploaded.name,
        size: uploaded.size,
        sizeKb,
        ext,
        mimeType,
        pages,
        buffer,
      })
    }
  }

  const totalPages = resolvedFiles.reduce((sum, f) => sum + f.pages, 0)
  const color: ColorMode = parsedPrefs.color === 'color' ? 'color' : 'bw'
  const sides: SidesMode = parsedPrefs.sides === 'double' ? 'double' : 'single'
  const paper: PaperSize =
    parsedPrefs.paper === 'a3' || parsedPrefs.paper === 'legal' ? parsedPrefs.paper : 'a4'
  const copies = Math.min(100, Math.max(1, Math.round(Number(parsedPrefs.copies ?? 1) || 1)))
  const pageSelection = parsedPrefs.pageSelection === 'custom' ? 'custom' : 'all'

  let pageRange =
    typeof parsedPrefs.pageRange === 'string' ? parsedPrefs.pageRange.slice(0, 240) : ''
  let selectedPages = 0
  let resolvedFilePageRanges: FilePagePreference[] | undefined

  if (
    pageSelection === 'custom' &&
    Array.isArray(parsedPrefs.filePageRanges) &&
    parsedPrefs.filePageRanges.length === resolvedFiles.length
  ) {
    resolvedFilePageRanges = []
    const labels: string[] = []
    for (let i = 0; i < resolvedFiles.length; i += 1) {
      const f = resolvedFiles[i]
      const rSpec = parsedPrefs.filePageRanges[i]
      const fSel = rSpec?.pageSelection === 'custom' ? 'custom' : 'all'
      const fRange =
        typeof rSpec?.pageRange === 'string' ? rSpec.pageRange.slice(0, 60) : ''
      const fCount =
        fSel === 'custom' ? parsePageRange(f.pages, fRange).length : f.pages

      if (fCount <= 0) {
        return NextResponse.json(
          { error: `Invalid custom page range for ${f.name}.` },
          { status: 400 },
        )
      }
      selectedPages += fCount
      resolvedFilePageRanges.push({
        name: f.name,
        pageSelection: fSel,
        pageRange: fSel === 'custom' ? fRange : '',
        selectedPages: fCount,
      })
      labels.push(
        `${f.name}: ${fSel === 'custom' ? fRange : `All (${f.pages})`}`,
      )
    }
    pageRange = labels.join(' | ').slice(0, 240)
  } else {
    selectedPages =
      pageSelection === 'custom'
        ? parsePageRange(totalPages, pageRange).length
        : totalPages
  }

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
  if (authUser?.phone && normalizePhone(authUser.phone) === customerPhone) {
    authUserId = authUser.id
    phoneVerified = true
  }

  if (SMS_OTP_ENABLED && !phoneVerified) {
    return NextResponse.json(
      { error: 'Please verify your mobile number via OTP before submitting.' },
      { status: 401 },
    )
  }

  const ensureCustomer = async (client: typeof shopDb.client) => {
    const { data: existingCust } = await client
      .from('customers')
      .select('id, user_id, phone_verified')
      .eq('phone_number', customerPhone)
      .maybeSingle()

    if (existingCust) {
      await client
        .from('customers')
        .update({
          full_name: customerName,
          ...(authUserId && !existingCust.user_id ? { user_id: authUserId } : {}),
          ...(phoneVerified && !existingCust.phone_verified
            ? { phone_verified: true, verified_at: new Date().toISOString() }
            : {}),
        })
        .eq('id', existingCust.id)
      return existingCust.id
    }

    const { data: insertedCust, error: custErr } = await client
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

    if (custErr || !insertedCust) {
      throw new Error(custErr?.message || 'Unable to register customer details.')
    }
    return insertedCust.id
  }

  // Run customer registration, central sync, global order number allocation, and storage check IN PARALLEL
  let shopCustomerId: string
  let centralCustomerId: string
  let orderNumber: string
  try {
    const [sCustId, cCustId, allocatedOrderNo, storageListRes] = await Promise.all([
      ensureCustomer(shopDb.client),
      shopDb.mode === 'central' ? Promise.resolve('') : ensureCustomer(central),
      allocateGlobalOrderNumber(central),
      isJson
        ? shopDb.client.storage
            .from('order-documents')
            .list(`${shop.id}/${directOrderId}`, { limit: 50 })
        : Promise.resolve({ data: null, error: null }),
    ])

    shopCustomerId = sCustId
    centralCustomerId = shopDb.mode === 'central' ? sCustId : cCustId
    orderNumber = allocatedOrderNo

    if (isJson) {
      if (storageListRes.error) {
        return NextResponse.json(
          { error: `Unable to verify uploaded files: ${storageListRes.error.message}` },
          { status: 500 },
        )
      }
      const existingNames = new Set((storageListRes.data ?? []).map((o) => o.name))
      for (const f of resolvedFiles) {
        const filenamePart = f.storagePath!.split('/').pop()!
        if (!existingNames.has(filenamePart)) {
          return NextResponse.json(
            { error: `Uploaded file ${f.name} was not found in storage. Please re-upload.` },
            { status: 400 },
          )
        }
      }
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to prepare order.' },
      { status: 500 },
    )
  }

  const orderId = directOrderId || crypto.randomUUID()

  const { data: orderRow, error: orderErr } = await shopDb.client
    .from('orders')
    .insert({
      id: orderId,
      order_number: orderNumber,
      shop_id: shop.id,
      customer_id: shopCustomerId,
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

  // Upload any multipart buffers in PARALLEL (direct JSON uploads are already in Storage!)
  const uploadedPathsForRollback: string[] = []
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

  if (!isJson) {
    const uploadResults = await Promise.all(
      resolvedFiles.map(async (file) => {
        const storagePath = `${shop.id}/${orderRow.id}/${crypto.randomUUID()}.${file.ext || 'bin'}`
        const { error: uploadErr } = await shopDb.client.storage
          .from('order-documents')
          .upload(storagePath, file.buffer!, {
            contentType: file.mimeType,
            upsert: false,
          })
        return { file, storagePath, uploadErr }
      }),
    )

    const failed = uploadResults.find((r) => r.uploadErr)
    if (failed) {
      const okPaths = uploadResults
        .filter((r) => !r.uploadErr)
        .map((r) => r.storagePath)
      if (okPaths.length > 0) {
        await shopDb.client.storage.from('order-documents').remove(okPaths)
      }
      await shopDb.client.from('orders').delete().eq('id', orderRow.id)
      return NextResponse.json(
        { error: `Failed to store ${failed.file.name}: ${failed.uploadErr?.message}` },
        { status: 500 },
      )
    }

    for (const r of uploadResults) {
      uploadedPathsForRollback.push(r.storagePath)
      docInserts.push({
        order_id: orderRow.id,
        shop_id: shop.id,
        storage_path: r.storagePath,
        original_filename: r.file.name,
        file_size: r.file.size,
        mime_type: r.file.mimeType,
        page_count: r.file.pages,
        deletion_status: 'active',
      })
    }
  } else {
    for (const file of resolvedFiles) {
      docInserts.push({
        order_id: orderRow.id,
        shop_id: shop.id,
        storage_path: file.storagePath!,
        original_filename: file.name,
        file_size: file.size,
        mime_type: file.mimeType,
        page_count: file.pages,
        deletion_status: 'active',
      })
    }
  }

  const summaryName =
    resolvedFiles.length > 1
      ? `${resolvedFiles[0].name} (+${resolvedFiles.length - 1} more)`
      : resolvedFiles[0].name
  const totalSizeKb = resolvedFiles.reduce((sum, f) => sum + f.sizeKb, 0)

  const [{ data: insertedDocs }] = await Promise.all([
    shopDb.client
      .from('order_documents')
      .insert(docInserts)
      .select('id, original_filename, file_size, page_count, deleted_at, deletion_scheduled_at'),
    shopDb.client.from('order_items').insert({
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
        fileCount: resolvedFiles.length,
        ...(resolvedFilePageRanges ? { filePageRanges: resolvedFilePageRanges } : {}),
      } as unknown as Json,
    }),
    shopDb.client.from('order_status_history').insert({
      order_id: orderRow.id,
      shop_id: shop.id,
      from_status: null,
      to_status: 'new',
      changed_by: authUserId,
      note: `Order submitted via public QR page (${resolvedFiles.length} ${
        resolvedFiles.length === 1 ? 'file' : 'files'
      })`,
    }),
    shopDb.client.from('notifications').insert({
      shop_id: shop.id,
      order_id: orderRow.id,
      audience: 'shop_owner',
      channel: 'in_app',
      title: `New order ${orderRow.order_number}`,
      body: `${customerName} uploaded ${summaryName} (${selectedPages} pages, ${copies} copies)`,
    }),
    central.from('order_routing_index').upsert({
      order_number: orderRow.order_number,
      shop_id: shop.id,
      customer_phone: customerPhone,
      status: 'new',
      estimated_amount: breakdown.total,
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
          ...(resolvedFilePageRanges ? { filePageRanges: resolvedFilePageRanges } : {}),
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

  if (!existingSession) {
    const token = encodeCustomerSessionToken({
      customerId: centralCustomerId,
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
