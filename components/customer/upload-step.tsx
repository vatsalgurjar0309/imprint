'use client'

import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DocumentPreviewDialog } from '@/components/document-preview-dialog'
import { ErrorText } from '@/components/section'
import {
  isImageFile,
  isSupportedFile,
  parseDocumentFromFile,
} from '@/lib/documents'
import { formatFileSize } from '@/lib/format'
import type { PrintDocument } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface UploadedFileItem {
  id: string
  doc: PrintDocument
  file: File
  uploadStatus?: 'idle' | 'uploading' | 'ready' | 'error'
  uploadProgress?: number
  uploadError?: string
}

interface UploadStepProps {
  items: UploadedFileItem[]
  maxFileSizeMb?: number
  maxFilesPerOrder?: number
  onChange: (items: UploadedFileItem[]) => void
  onFilesAdded?: (added: UploadedFileItem[]) => void
}

export function UploadStep({
  items,
  maxFileSizeMb = 50,
  maxFilesPerOrder = 10,
  onChange,
  onFilesAdded,
}: UploadStepProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [error, setError] = useState('')
  const [previewItem, setPreviewItem] = useState<UploadedFileItem | null>(null)
  const [localUrl, setLocalUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!previewItem) {
      setLocalUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(previewItem.file)
    setLocalUrl(objectUrl)
    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [previewItem])

  const maxTotalMb = Math.min(500, maxFileSizeMb * maxFilesPerOrder)

  async function acceptFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList)
    if (incoming.length === 0) return

    if (items.length + incoming.length > maxFilesPerOrder) {
      setError(`You can upload up to ${maxFilesPerOrder} files per order.`)
      return
    }

    let runningBytes = items.reduce((sum, item) => sum + item.file.size, 0)

    for (const selectedFile of incoming) {
      if (!isSupportedFile(selectedFile.name)) {
        setError(
          `Unsupported file "${selectedFile.name}". Please upload PDF, DOC, DOCX, JPG or PNG files.`,
        )
        return
      }
      if (selectedFile.size > maxFileSizeMb * 1024 * 1024) {
        setError(
          `"${selectedFile.name}" is larger than ${maxFileSizeMb} MB. Please upload a smaller file.`,
        )
        return
      }
      runningBytes += selectedFile.size
    }

    if (runningBytes > maxTotalMb * 1024 * 1024) {
      setError(`Total combined upload size cannot exceed ${maxTotalMb} MB per order.`)
      return
    }

    setError('')
    setParsing(true)
    try {
      // Parse all selected PDF/image page counts in parallel
      const parsedItems = await Promise.all(
        incoming.map(async (file): Promise<UploadedFileItem> => {
          const doc = await parseDocumentFromFile(file)
          return {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            doc,
            file,
            uploadStatus: 'idle',
          }
        }),
      )
      onChange([...items, ...parsedItems])
      onFilesAdded?.(parsedItems)
    } finally {
      setParsing(false)
    }
  }

  function removeItem(id: string) {
    setError('')
    onChange(items.filter((item) => item.id !== id))
  }

  function handleDrop(event: React.DragEvent<HTMLElement>) {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files?.length) {
      void acceptFiles(event.dataTransfer.files)
    }
  }

  const totalPages = items.reduce((sum, item) => sum + item.doc.pages, 0)
  const totalSizeKb = items.reduce((sum, item) => sum + item.doc.sizeKb, 0)

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={inputRef}
        id="customer-document-upload"
        type="file"
        multiple
        className="sr-only"
        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
        onChange={(event) => {
          if (event.target.files?.length) {
            void acceptFiles(event.target.files)
          }
          event.target.value = ''
        }}
      />

      {items.length > 0 ? (
        <>
          <ul className="flex flex-col gap-2.5">
            {items.map((item, idx) => {
              const Icon = isImageFile(item.doc.name) ? ImageIcon : FileText
              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                      <Icon className="size-4.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium break-all text-foreground">
                          {items.length > 1 ? `${idx + 1}. ` : ''}
                          {item.doc.name}
                        </p>
                        {item.uploadStatus === 'uploading' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-medium text-primary tabular-nums">
                            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                            Uploading
                            {typeof item.uploadProgress === 'number' &&
                            item.uploadProgress > 0
                              ? ` ${item.uploadProgress}%`
                              : '...'}
                          </span>
                        ) : item.uploadStatus === 'ready' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">
                            <CheckCircle2 className="size-3" aria-hidden="true" />
                            Ready
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.doc.pages} {item.doc.pages === 1 ? 'page' : 'pages'} ·{' '}
                        {formatFileSize(item.doc.sizeKb)}
                      </p>
                      {item.uploadStatus === 'error' && item.uploadError ? (
                        <p className="mt-0.5 text-xs text-destructive">
                          {item.uploadError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 px-2.5"
                      onClick={() => setPreviewItem(item)}
                    >
                      <Eye className="size-3.5" aria-hidden="true" />
                      Preview
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 px-2.5 text-destructive hover:bg-danger-soft hover:text-destructive"
                      onClick={() => removeItem(item.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>

          <div
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={cn(
              'flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors sm:flex-row sm:items-center',
              dragging ? 'border-primary bg-info-soft' : 'border-border bg-muted/20',
            )}
          >
            <p className="text-xs font-medium text-muted-foreground">
              {items.length} {items.length === 1 ? 'file' : 'files'} selected ·{' '}
              <span className="text-foreground">
                {totalPages} total {totalPages === 1 ? 'page' : 'pages'}
              </span>{' '}
              · {formatFileSize(totalSizeKb)}
            </p>
            {items.length < maxFilesPerOrder ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={parsing}
                onClick={() => inputRef.current?.click()}
                className="h-8 gap-1.5 px-3"
              >
                {parsing ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-3.5" aria-hidden="true" />
                )}
                {parsing ? 'Reading files…' : 'Add more files'}
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <label
          htmlFor="customer-document-upload"
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-9 text-center transition-colors',
            dragging
              ? 'border-primary bg-info-soft'
              : 'border-border bg-muted/40 hover:border-primary/50 hover:bg-muted/70',
          )}
        >
          <span className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-primary">
            {parsing ? (
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="size-5" aria-hidden="true" />
            )}
          </span>
          <span className="mt-3 text-sm font-medium text-foreground">
            {parsing ? 'Reading document pages…' : 'Drag and drop one or more documents here'}
          </span>
          <span className="mt-1 text-xs text-muted-foreground">or</span>
          <span className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground shadow-[0_1px_2px_rgba(31,35,40,0.04)]">
            <FileUp className="size-4" aria-hidden="true" />
            Browse files
          </span>
          <span className="mt-4 text-xs text-muted-foreground">
            PDF, DOC, DOCX, JPG, PNG · Up to {maxFilesPerOrder} files ({maxFileSizeMb} MB per file)
          </span>
        </label>
      )}

      {error ? (
        <div className="mt-1">
          <ErrorText>{error}</ErrorText>
        </div>
      ) : null}

      <DocumentPreviewDialog
        open={!!previewItem}
        onOpenChange={(open) => {
          if (!open) setPreviewItem(null)
        }}
        document={previewItem?.doc ?? null}
        localFileUrl={localUrl}
      />
    </div>
  )
}
