import crypto from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { PDFDocument } from 'pdf-lib'
import { getCustomerSession } from '@/lib/auth/customer-session'
import { estimatePages, fileExtension, isImageFile, isSupportedFile } from '@/lib/documents'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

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
  const session = await getCustomerSession()
  if (!session) {
    return NextResponse.json({ error: 'Please sign in with your mobile number first.' }, { status: 401 })
  }

  const admin = createSupabaseAdminClient()
  const { data: customerRow } = await admin
    .from('customers')
    .select('id, user_id')
    .eq('id', session.customerId)
    .maybeSingle()

  if (!customerRow) {
    return NextResponse.json({ error: 'Customer session is no longer valid.' }, { status: 401 })
  }

  const contentType = request.headers.get('content-type') || ''

  // Mode 1: Copy document from an existing order owned by this customer into customer-vault
  if (contentType.includes('application/json')) {
    let body: Record<string, unknown>
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
    }

    const orderNumber = typeof body.fromOrderNumber === 'string' ? body.fromOrderNumber.trim() : ''
    if (!orderNumber) {
      return NextResponse.json({ error: 'fromOrderNumber is required.' }, { status: 400 })
    }

    const { data: orderRow } = await admin
      .from('orders')
      .select('id')
      .eq('order_number', orderNumber)
      .eq('customer_id', session.customerId)
      .maybeSingle()

    if (!orderRow) {
      return NextResponse.json({ error: 'Order not found for your account.' }, { status: 404 })
    }

    const { data: orderDoc } = await admin
      .from('order_documents')
      .select('storage_path, original_filename, file_size, mime_type, page_count, deleted_at')
      .eq('order_id', orderRow.id)
      .limit(1)
      .maybeSingle()

    if (!orderDoc || orderDoc.deleted_at) {
      return NextResponse.json({ error: 'Order document is no longer available.' }, { status: 404 })
    }

    const { data: fileData, error: dlErr } = await admin.storage
      .from('order-documents')
      .download(orderDoc.storage_path)

    if (dlErr || !fileData) {
      return NextResponse.json(
        { error: dlErr?.message || 'Unable to copy document to vault.' },
        { status: 500 },
      )
    }

    const ext = fileExtension(orderDoc.original_filename) || 'bin'
    const vaultPath = `vault/${session.customerId}/${crypto.randomUUID()}.${ext}`
    const buf = Buffer.from(await fileData.arrayBuffer())

    const { error: upErr } = await admin.storage
      .from('customer-vault')
      .upload(vaultPath, buf, { contentType: orderDoc.mime_type, upsert: false })

    if (upErr) {
      return NextResponse.json({ error: upErr.message }, { status: 500 })
    }

    const { data: inserted, error: insErr } = await admin
      .from('customer_documents')
      .insert({
        customer_id: session.customerId,
        user_id: customerRow.user_id,
        storage_path: vaultPath,
        original_filename: orderDoc.original_filename,
        file_size: orderDoc.file_size,
        mime_type: orderDoc.mime_type,
        page_count: orderDoc.page_count,
      })
      .select('id, original_filename, file_size, page_count, created_at')
      .single()

    if (insErr || !inserted) {
      await admin.storage.from('customer-vault').remove([vaultPath])
      return NextResponse.json(
        { error: insErr?.message || 'Unable to save document to vault.' },
        { status: 500 },
      )
    }

    return NextResponse.json(
      {
        document: {
          id: inserted.id,
          name: inserted.original_filename,
          sizeKb: Math.max(1, Math.round(inserted.file_size / 1024)),
          pages: inserted.page_count,
          addedAt: new Date(inserted.created_at).getTime(),
        },
      },
      { status: 201 },
    )
  }

  // Mode 2: Direct multipart file upload to customer-vault
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 })
  }

  const fileEntry = formData.get('file')
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return NextResponse.json({ error: 'Please select a file to upload.' }, { status: 400 })
  }
  if (!isSupportedFile(fileEntry.name)) {
    return NextResponse.json(
      { error: 'Unsupported file type. Upload PDF, DOC, DOCX, JPG, or PNG.' },
      { status: 400 },
    )
  }
  if (fileEntry.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'File exceeds 50 MB limit.' }, { status: 400 })
  }

  const ext = fileExtension(fileEntry.name)
  const buf = Buffer.from(await fileEntry.arrayBuffer())
  const sizeKb = Math.max(1, Math.round(fileEntry.size / 1024))
  let pages = isImageFile(fileEntry.name) ? 1 : estimatePages(fileEntry.name, sizeKb)

  if (ext === 'pdf') {
    try {
      const pdf = await PDFDocument.load(buf, { ignoreEncryption: true })
      const count = pdf.getPageCount()
      if (count > 0) pages = count
    } catch {
      // keep fallback
    }
  }

  const mimeType = fileEntry.type || MIME_BY_EXT[ext] || 'application/octet-stream'
  const vaultPath = `vault/${session.customerId}/${crypto.randomUUID()}.${ext || 'bin'}`

  const { error: upErr } = await admin.storage
    .from('customer-vault')
    .upload(vaultPath, buf, { contentType: mimeType, upsert: false })

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 500 })
  }

  const { data: inserted, error: insErr } = await admin
    .from('customer_documents')
    .insert({
      customer_id: session.customerId,
      user_id: customerRow.user_id,
      storage_path: vaultPath,
      original_filename: fileEntry.name,
      file_size: fileEntry.size,
      mime_type: mimeType,
      page_count: pages,
    })
    .select('id, original_filename, file_size, page_count, created_at')
    .single()

  if (insErr || !inserted) {
    await admin.storage.from('customer-vault').remove([vaultPath])
    return NextResponse.json(
      { error: insErr?.message || 'Unable to record vault document.' },
      { status: 500 },
    )
  }

  return NextResponse.json(
    {
      document: {
        id: inserted.id,
        name: inserted.original_filename,
        sizeKb: Math.max(1, Math.round(inserted.file_size / 1024)),
        pages: inserted.page_count,
        addedAt: new Date(inserted.created_at).getTime(),
      },
    },
    { status: 201 },
  )
}
