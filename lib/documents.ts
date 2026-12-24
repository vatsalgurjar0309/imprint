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

/**
 * The prototype does not read real documents, so page counts are estimated
 * deterministically from the file type and size.
 */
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
