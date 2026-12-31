import { NextResponse, type NextRequest } from 'next/server'
import { PDFDocument, type PDFPage } from 'pdf-lib'
import { requireActiveShopApi } from '@/lib/auth/session'
import { fileExtension, isImageFile } from '@/lib/documents'
import { parsePageRange } from '@/lib/pricing'
import { getShopDataClient } from '@/lib/supabase/tenant-db'

const PAPER_DIMS: Record<'a4' | 'a3' | 'legal', [number, number]> = {
  a4: [595.28, 841.89],
  a3: [841.89, 1190.55],
  legal: [612, 1008],
}

/**
 * GET /api/owner/documents/print?orderNumber=PF-1054
 * Prepares a single print-ready PDF with:
 * - Combined PDF/image files from the order
 * - Exact requested page range extracted (when custom range is selected)
 * - Exact paper dimensions (A4 / A3 / Legal, preserving portrait vs landscape)
 * - Copies & collation baked into the PDF when output <= 80 pages
 */
export async function GET(request: NextRequest) {
  const auth = await requireActiveShopApi()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const orderNumber = String(request.nextUrl.searchParams.get('orderNumber') ?? '').trim()
  if (!orderNumber) {
    return NextResponse.json({ error: 'orderNumber is required.' }, { status: 400 })
  }

  const shopId = auth.ctx.membership.shopId
  const shopDb = await getShopDataClient(shopId)

  const { data: orderRow } = await shopDb.client
    .from('orders')
    .select('*')
    .eq('shop_id', shopId)
    .eq('order_number', orderNumber)
    .maybeSingle()

  if (!orderRow) {
    return NextResponse.json({ error: 'Order not found for your shop.' }, { status: 404 })
  }

  const [{ data: docRows }, { data: itemRow }] = await Promise.all([
    shopDb.client
      .from('order_documents')
      .select('id, storage_path, original_filename, mime_type, deleted_at')
      .eq('order_id', orderRow.id)
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
    shopDb.client
      .from('order_items')
      .select('metadata')
      .eq('order_id', orderRow.id)
      .limit(1)
      .maybeSingle(),
  ])

  const activeDocs = (docRows ?? []).filter((d) => !d.deleted_at)
  if (activeDocs.length === 0) {
    return NextResponse.json(
      { error: 'Files for this order have already been permanently deleted.' },
      { status: 404 },
    )
  }

  const rawMeta = (itemRow?.metadata ?? {}) as {
    filePageRanges?: {
      pageSelection?: 'all' | 'custom'
      pageRange?: string
    }[]
  }
  const perFileRanges = Array.isArray(rawMeta.filePageRanges)
    ? rawMeta.filePageRanges
    : null

  const [baseW, baseH] = PAPER_DIMS[orderRow.paper_size] ?? PAPER_DIMS.a4
  const stagingDoc = await PDFDocument.create()
  const skippedWordFiles: string[] = []

  for (let docIdx = 0; docIdx < activeDocs.length; docIdx += 1) {
    const doc = activeDocs[docIdx]
    const ext = fileExtension(doc.original_filename)
    if (ext === 'doc' || ext === 'docx') {
      skippedWordFiles.push(doc.original_filename)
      continue
    }

    const { data: blob, error: dlErr } = await shopDb.client.storage
      .from('order-documents')
      .download(doc.storage_path)

    if (dlErr || !blob) continue
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const fileRangeSpec = perFileRanges?.[docIdx]

    if (isImageFile(doc.original_filename)) {
      const img =
        ext === 'png'
          ? await stagingDoc.embedPng(bytes)
          : await stagingDoc.embedJpg(bytes)
      const isLandscape = img.width > img.height
      const pageW = isLandscape ? baseH : baseW
      const pageH = isLandscape ? baseW : baseH
      const page = stagingDoc.addPage([pageW, pageH])
      const margin = 24
      const maxW = pageW - margin * 2
      const maxH = pageH - margin * 2
      const scale = Math.min(maxW / img.width, maxH / img.height)
      const drawW = img.width * scale
      const drawH = img.height * scale
      page.drawImage(img, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      })
    } else if (ext === 'pdf') {
      try {
        const srcPdf = await PDFDocument.load(bytes, { ignoreEncryption: true })
        const srcPages = srcPdf.getPages()

        let allowedIndices: number[]
        if (
          fileRangeSpec?.pageSelection === 'custom' &&
          typeof fileRangeSpec.pageRange === 'string' &&
          fileRangeSpec.pageRange.trim()
        ) {
          allowedIndices = parsePageRange(srcPages.length, fileRangeSpec.pageRange).map(
            (n) => n - 1,
          )
        } else {
          allowedIndices = srcPages.map((_, idx) => idx)
        }

        for (const pIdx of allowedIndices) {
          const srcPage = srcPages[pIdx]
          if (!srcPage) continue
          const { width: srcW, height: srcH } = srcPage.getSize()
          const isLandscape = srcW > srcH
          const pageW = isLandscape ? baseH : baseW
          const pageH = isLandscape ? baseW : baseH
          const embedded = await stagingDoc.embedPage(srcPage)
          const targetPage: PDFPage = stagingDoc.addPage([pageW, pageH])
          const scale = Math.min(pageW / srcW, pageH / srcH)
          const drawW = srcW * scale
          const drawH = srcH * scale
          targetPage.drawPage(embedded, {
            x: (pageW - drawW) / 2,
            y: (pageH - drawH) / 2,
            width: drawW,
            height: drawH,
          })
        }
      } catch {
        skippedWordFiles.push(doc.original_filename)
      }
    }
  }

  const totalStagedPages = stagingDoc.getPageCount()
  if (totalStagedPages === 0) {
    return NextResponse.json(
      {
        error:
          skippedWordFiles.length > 0
            ? `Word files (${skippedWordFiles.join(', ')}) cannot open directly in Chrome print preview. Use Preview / Download to print from Word.`
            : 'No printable PDF or image files found for this order.',
        skippedWordFiles,
      },
      { status: 422 },
    )
  }

  const chosenIndices =
    !perFileRanges && orderRow.page_selection === 'custom' && orderRow.page_range
      ? parsePageRange(totalStagedPages, orderRow.page_range).map((n) => n - 1)
      : Array.from({ length: totalStagedPages }, (_, i) => i)

  const pageIndicesToUse =
    chosenIndices.length > 0
      ? chosenIndices
      : Array.from({ length: totalStagedPages }, (_, i) => i)

  const finalDoc = await PDFDocument.create()
  const copies = Math.max(1, orderRow.copies || 1)
  const bakeCopies = copies > 1 && pageIndicesToUse.length * copies <= 80

  if (bakeCopies) {
    if (orderRow.collate_pages) {
      for (let c = 0; c < copies; c += 1) {
        const copied = await finalDoc.copyPages(stagingDoc, pageIndicesToUse)
        copied.forEach((p) => finalDoc.addPage(p))
      }
    } else {
      for (const idx of pageIndicesToUse) {
        for (let c = 0; c < copies; c += 1) {
          const [copied] = await finalDoc.copyPages(stagingDoc, [idx])
          finalDoc.addPage(copied)
        }
      }
    }
  } else {
    const copied = await finalDoc.copyPages(stagingDoc, pageIndicesToUse)
    copied.forEach((p) => finalDoc.addPage(p))
  }

  const outBytes = await finalDoc.save()
  const headers = new Headers({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="${orderRow.order_number}-print.pdf"`,
    'Cache-Control': 'no-store',
    'X-Print-Copies-Baked': bakeCopies || copies === 1 ? 'true' : 'false',
    'X-Print-Output-Pages': String(finalDoc.getPageCount()),
  })
  if (skippedWordFiles.length > 0) {
    headers.set('X-Print-Skipped-Files', skippedWordFiles.join(', '))
  }

  return new NextResponse(Buffer.from(outBytes), { status: 200, headers })
}
