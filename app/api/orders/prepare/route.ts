import crypto from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { fileExtension, isSupportedFile } from '@/lib/documents'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

interface PrepareFileInput {
  name: string
  size: number
}

/**
 * POST /api/orders/prepare
 * Validates upload limits against the shop's configured settings and issues
 * short-lived signed upload URLs directly into that shop's Supabase bucket
 * (`order-documents`), avoiding Vercel Serverless payload limits for large files.
 */
export async function POST(request: NextRequest) {
  let body: {
    orderId?: string
    shopId?: string
    shopSlug?: string
    files?: PrepareFileInput[]
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  const requestedOrderId =
    typeof body.orderId === 'string' && uuidRegex.test(body.orderId.trim())
      ? body.orderId.trim()
      : null

  const shopIdRaw = typeof body.shopId === 'string' ? body.shopId.trim() : ''
  const shopSlugRaw =
    typeof body.shopSlug === 'string' ? body.shopSlug.trim().toLowerCase() : ''
  const files = Array.isArray(body.files) ? body.files : []

  if (files.length === 0) {
    return NextResponse.json(
      { error: 'Please select at least one file to upload.' },
      { status: 400 },
    )
  }

  const central = createSupabaseAdminClient()
  const shopQuery = shopIdRaw
    ? central.from('shops').select('id, status').eq('id', shopIdRaw).maybeSingle()
    : central.from('shops').select('id, status').eq('slug', shopSlugRaw).maybeSingle()

  const { data: shop } = await shopQuery
  if (!shop || shop.status === 'deleted') {
    return NextResponse.json({ error: 'Print shop not found.' }, { status: 404 })
  }
  if (shop.status !== 'active') {
    return NextResponse.json(
      { error: 'This shop is currently suspended and cannot accept new orders.' },
      { status: 403 },
    )
  }

  const [{ data: settingsRow }, session] = await Promise.all([
    central.from('shop_settings').select('*').eq('shop_id', shop.id).maybeSingle(),
    getCustomerSession(),
  ])

  if (!session) {
    return NextResponse.json(
      { error: 'Please enter your name and mobile number before uploading.' },
      { status: 401 },
    )
  }

  const acceptingOrders = settingsRow?.accepting_orders ?? true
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
      })
    | null

  const maxFileSizeMb = Math.min(100, Math.max(5, Number(extSettings?.max_file_size_mb ?? 50)))
  const maxFilesPerOrder = Math.min(
    25,
    Math.max(1, Number(extSettings?.max_files_per_order ?? 10)),
  )
  const maxFileBytes = maxFileSizeMb * 1024 * 1024

  if (files.length > maxFilesPerOrder) {
    return NextResponse.json(
      { error: `This shop allows at most ${maxFilesPerOrder} files per order.` },
      { status: 400 },
    )
  }

  for (const f of files) {
    if (!f || typeof f.name !== 'string' || !isSupportedFile(f.name)) {
      return NextResponse.json(
        {
          error: `Unsupported file type (${f?.name ?? 'unknown'}). Upload PDF, DOC, DOCX, JPG, or PNG files.`,
        },
        { status: 400 },
      )
    }
    if (typeof f.size !== 'number' || f.size <= 0 || f.size > maxFileBytes) {
      return NextResponse.json(
        { error: `${f.name} exceeds this shop's ${maxFileSizeMb} MB per-file limit.` },
        { status: 400 },
      )
    }
  }

  const orderId = requestedOrderId || crypto.randomUUID()
  const shopDb = await getShopDataClient(shop.id)

  const signedResults = await Promise.all(
    files.map(async (f) => {
      const ext = fileExtension(f.name) || 'bin'
      const storagePath = `${shop.id}/${orderId}/${crypto.randomUUID()}.${ext}`
      const { data, error } = await shopDb.client.storage
        .from('order-documents')
        .createSignedUploadUrl(storagePath)
      return { name: f.name, storagePath, data, error }
    }),
  )

  const failed = signedResults.find((r) => r.error || !r.data)
  if (failed) {
    return NextResponse.json(
      { error: failed.error?.message || 'Unable to prepare storage upload for this shop.' },
      { status: 500 },
    )
  }

  const uploadTargets = signedResults.map((r) => ({
    name: r.name,
    storagePath: r.storagePath,
    signedUrl: r.data!.signedUrl,
    token: r.data!.token,
  }))

  return NextResponse.json({
    orderId,
    uploadTargets,
    maxFileSizeMb,
    maxFilesPerOrder,
  })
}
