'use client'

import { useEffect, useState } from 'react'
import { Eye, FileText, FileUp, Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react'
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

const MAX_FILE_MB = 50

interface UploadStepProps {
  document: PrintDocument | null
  file: File | null
  sourceLabel?: string | null
  onChange: (document: PrintDocument | null, file: File | null) => void
}

export function UploadStep({ document, file, sourceLabel, onChange }: UploadStepProps) {
  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [error, setError] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [localUrl, setLocalUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!file) {
      setLocalUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(file)
    setLocalUrl(objectUrl)
    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  async function acceptFile(selectedFile: File) {
    if (!isSupportedFile(selectedFile.name)) {
      setError('This file type is not supported. Please upload a PDF, DOC, DOCX, JPG or PNG.')
      return
    }
    if (selectedFile.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`This file is larger than ${MAX_FILE_MB} MB. Please upload a smaller file.`)
      return
    }
    setError('')
    setParsing(true)
    try {
      const parsed = await parseDocumentFromFile(selectedFile)
      onChange(parsed, selectedFile)
    } finally {
      setParsing(false)
    }
  }

  function handleDrop(event: React.DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDragging(false)
    const dropped = event.dataTransfer.files?.[0]
    if (dropped) void acceptFile(dropped)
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
              onClick={() => onChange(null, null)}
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
          localFileUrl={localUrl}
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
          {parsing ? (
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="size-5" aria-hidden="true" />
          )}
        </span>
        <span className="mt-3 text-sm font-medium text-foreground">
          {parsing ? 'Reading document pages…' : 'Drag and drop your document here'}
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
            const selected = event.target.files?.[0]
            if (selected) void acceptFile(selected)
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
    </div>
  )
}
