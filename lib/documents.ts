import { PDFDocument } from 'pdf-lib'
import type { PrintDocument } from './types'

export const SUPPORTED_UPLOAD_TYPES = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png']

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

export function isSupportedFile(name: string): boolean {
  return SUPPORTED_UPLOAD_TYPES.includes(fileExtension(name))
}

export function isImageFile(name: string): boolean {
  return ['jpg', 'jpeg', 'png'].includes(fileExtension(name))
}

export function estimatePages(name: string, sizeKb: number): number {
  if (isImageFile(name)) return 1
  return Math.max(1, Math.min(80, Math.round(sizeKb / 90)))
}

export function mockDocumentFromFile(file: { name: string; size: number }): PrintDocument {
  const sizeKb = Math.max(1, Math.round(file.size / 1024))
  return {
    name: file.name,
    sizeKb,
    pages: estimatePages(file.name, sizeKb),
  }
}

const FULL_PDF_PARSE_LIMIT_BYTES = 3 * 1024 * 1024

/**
 * Fast header/trailer byte scan for PDFs larger than 3 MB so uploading starts
 * immediately without loading multi-megabyte buffers into pdf-lib.
 */
async function fastPdfPageCount(file: File): Promise<number | null> {
  const sliceBytes = 512 * 1024
  const decoder = new TextDecoder('latin1')
  const chunks: string[] = [
    decoder.decode(await file.slice(0, Math.min(file.size, sliceBytes)).arrayBuffer()),
  ]
  if (file.size > sliceBytes) {
    chunks.push(
      decoder.decode(
        await file.slice(Math.max(sliceBytes, file.size - sliceBytes), file.size).arrayBuffer(),
      ),
    )
  }

  let bestCount = 0
  const pagesDictRegex = /<<[\s\S]{0,2000}?\/Type\s*\/Pages\b[\s\S]{0,2000}?>>/g
  for (const text of chunks) {
    let match: RegExpExecArray | null
    while ((match = pagesDictRegex.exec(text)) !== null) {
      const countMatch = /\/Count\s+(\d+)/.exec(match[0])
      if (countMatch) {
        const parsed = Number.parseInt(countMatch[1], 10)
        if (Number.isFinite(parsed) && parsed > bestCount && parsed < 50000) {
          bestCount = parsed
        }
      }
    }
  }
  return bestCount > 0 ? bestCount : null
}

/**
 * Extracts real page counts for PDFs (via fast slice scan for large PDFs or
 * pdf-lib for <= 3 MB) and images (1 page), falling back cleanly.
 */
export async function parseDocumentFromFile(file: File): Promise<PrintDocument> {
  const sizeKb = Math.max(1, Math.round(file.size / 1024))
  const ext = fileExtension(file.name)

  if (isImageFile(file.name)) {
    return { name: file.name, sizeKb, pages: 1 }
  }

  if (ext === 'pdf') {
    try {
      if (file.size > FULL_PDF_PARSE_LIMIT_BYTES) {
        const fastCount = await fastPdfPageCount(file)
        if (fastCount && fastCount > 0) {
          return { name: file.name, sizeKb, pages: fastCount }
        }
      } else {
        const buffer = await file.arrayBuffer()
        const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true })
        const count = pdf.getPageCount()
        if (count > 0) {
          return { name: file.name, sizeKb, pages: count }
        }
      }
    } catch {
      // Fall through to size-based fallback if PDF header is unreadable
    }
  }

  return {
    name: file.name,
    sizeKb,
    pages: estimatePages(file.name, sizeKb),
  }
}
