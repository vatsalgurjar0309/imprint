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

/**
 * Extracts real page counts for PDFs (via pdf-lib) and images (1 page),
 * falling back to deterministic size estimation for DOC/DOCX or encrypted PDFs.
 */
export async function parseDocumentFromFile(file: File): Promise<PrintDocument> {
  const sizeKb = Math.max(1, Math.round(file.size / 1024))
  const ext = fileExtension(file.name)

  if (isImageFile(file.name)) {
    return { name: file.name, sizeKb, pages: 1 }
  }

  if (ext === 'pdf') {
    try {
      const buffer = await file.arrayBuffer()
      const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true })
      const count = pdf.getPageCount()
      if (count > 0) {
        return { name: file.name, sizeKb, pages: count }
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
