'use client'

import { useState } from 'react'
import { Eye, FileText, FileUp, Image as ImageIcon, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DocumentPreviewDialog } from '@/components/document-preview-dialog'
import { ErrorText } from '@/components/section'
import { SAMPLE_UPLOAD } from '@/lib/mock-data'
import {
  isImageFile,
  isSupportedFile,
  mockDocumentFromFile,
} from '@/lib/documents'
import { formatFileSize } from '@/lib/format'
import type { PrintDocument } from '@/lib/types'
import { cn } from '@/lib/utils'

const MAX_FILE_MB = 50

interface UploadStepProps {
  document: PrintDocument | null
  sourceLabel?: string | null
  onChange: (document: PrintDocument | null) => void
}

export function UploadStep({ document, sourceLabel, onChange }: UploadStepProps) {
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)

  function acceptFile(file: File) {
    if (!isSupportedFile(file.name)) {
      setError('This file type is not supported. Please upload a PDF, DOC, DOCX, JPG or PNG.')
      return
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`This file is larger than ${MAX_FILE_MB} MB. Please upload a smaller file.`)
      return
    }
    setError('')
    onChange(mockDocumentFromFile(file))
  }

  function handleDrop(event: React.DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) acceptFile(file)
  }

  if (document) {
    const Icon = isImageFile(document.name) ? ImageIcon : FileText
    return (
      <div>
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium break-all text-foreground">
                {document.name}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {document.pages} {document.pages === 1 ? 'page' : 'pages'} ·{' '}
                {formatFileSize(document.sizeKb)}
                {sourceLabel ? ` · ${sourceLabel}` : ''}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-1.5 px-3"
              onClick={() => setPreviewOpen(true)}
            >
              <Eye className="size-4" aria-hidden="true" />
              Preview
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-1.5 px-3 text-destructive hover:bg-danger-soft hover:text-destructive"
              onClick={() => onChange(null)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove
            </Button>
          </div>
        </div>

        <DocumentPreviewDialog
          open={previewOpen}
          onOpenChange={setPreviewOpen}
          document={document}
        />
      </div>
    )
  }

  return (
    <div>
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
          <Upload className="size-5" aria-hidden="true" />
        </span>
        <span className="mt-3 text-sm font-medium text-foreground">
          Drag and drop your document here
        </span>
        <span className="mt-1 text-xs text-muted-foreground">or</span>
        <span className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground shadow-[0_1px_2px_rgba(31,35,40,0.04)]">
          <FileUp className="size-4" aria-hidden="true" />
          Browse files
        </span>
        <input
          id="customer-document-upload"
          type="file"
          className="sr-only"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) acceptFile(file)
            event.target.value = ''
          }}
        />
        <span className="mt-4 text-xs text-muted-foreground">
          Supports PDF, DOC, DOCX, JPG and PNG · Up to {MAX_FILE_MB} MB
        </span>
      </label>

      {error ? (
        <div className="mt-2">
          <ErrorText>{error}</ErrorText>
        </div>
      ) : null}

      <p className="mt-3 text-xs text-muted-foreground">
        Just exploring?{' '}
        <button
          type="button"
          className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
          onClick={() => {
            setError('')
            onChange(SAMPLE_UPLOAD)
          }}
        >
          Use a sample document
        </button>
      </p>
    </div>
  )
}
