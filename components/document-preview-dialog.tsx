'use client'

import { useEffect, useState } from 'react'
import { Download, ExternalLink, FileText, Loader2, Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { isImageFile, fileExtension } from '@/lib/documents'
import { formatFileSize } from '@/lib/format'
import { PAPER_LABELS } from '@/lib/pricing'
import type { PrintDocument, PrintPreferences } from '@/lib/types'

interface DocumentPreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  document: PrintDocument | null
  orderId?: string
  previewEndpoint?: string
  localFileUrl?: string | null
  preferences?: PrintPreferences | null
  customerName?: string
}

export function DocumentPreviewDialog({
  open,
  onOpenChange,
  document,
  orderId,
  previewEndpoint = '/api/owner/documents/preview',
  localFileUrl,
  preferences,
  customerName,
}: DocumentPreviewDialogProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [loadingUrl, setLoadingUrl] = useState(false)
  const [urlError, setUrlError] = useState('')

  useEffect(() => {
    if (!open || !orderId || localFileUrl) {
      setSignedUrl(null)
      setUrlError('')
      setLoadingUrl(false)
      return
    }

    let cancelled = false
    setLoadingUrl(true)
    setUrlError('')

    fetch(`${previewEndpoint}?orderNumber=${encodeURIComponent(orderId)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || 'Preview unavailable')
        if (!cancelled) setSignedUrl(json.url)
      })
      .catch((err) => {
        if (!cancelled) {
          setUrlError(err instanceof Error ? err.message : 'Unable to load preview.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingUrl(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, orderId, previewEndpoint, localFileUrl])

  if (!document) return null

  const paper = preferences ? PAPER_LABELS[preferences.paper] : null
  const previewSrc = localFileUrl || signedUrl
  const ext = fileExtension(document.name)
  const isImage = isImageFile(document.name)
  const isPdf = ext === 'pdf'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-start gap-2 pr-6 text-[15px] leading-snug">
            <FileText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="break-all">{document.name}</span>
          </DialogTitle>
          <DialogDescription>
            {document.pages} {document.pages === 1 ? 'page' : 'pages'} ·{' '}
            {formatFileSize(document.sizeKb)}
            {customerName ? ` · Uploaded by ${customerName}` : ''}
          </DialogDescription>
        </DialogHeader>

        {preferences ? (
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary">
              {preferences.color === 'bw' ? 'Black & White' : 'Colour'}
            </Badge>
            <Badge variant="secondary">
              {preferences.sides === 'single' ? 'Single-sided' : 'Double-sided'}
            </Badge>
            <Badge variant="secondary">{paper}</Badge>
            <Badge variant="secondary">
              {preferences.copies} {preferences.copies === 1 ? 'copy' : 'copies'}
            </Badge>
            {preferences.pageSelection === 'custom' ? (
              <Badge variant="secondary">
                Pages {preferences.pageRange} ({preferences.selectedPages})
              </Badge>
            ) : null}
            {preferences.staple ? <Badge variant="secondary">Stapled</Badge> : null}
            {preferences.collate && preferences.copies > 1 ? (
              <Badge variant="secondary">Collated</Badge>
            ) : null}
          </div>
        ) : null}

        <div className="rounded-lg border border-border bg-muted p-3 sm:p-4">
          {loadingUrl ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              Loading secure document preview…
            </div>
          ) : urlError ? (
            <div className="flex h-48 flex-col items-center justify-center px-4 text-center text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Preview unavailable</p>
              <p className="mt-1 text-xs">{urlError}</p>
            </div>
          ) : previewSrc && isImage ? (
            <div className="flex justify-center">
              <img
                src={previewSrc}
                alt={document.name}
                className="max-h-[420px] rounded-md border border-border bg-card object-contain"
              />
            </div>
          ) : previewSrc && isPdf ? (
            <iframe
              src={previewSrc}
              title={`Preview of ${document.name}`}
              className="h-[420px] w-full rounded-md border border-border bg-card"
            />
          ) : previewSrc ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <FileText className="size-8 text-primary" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-foreground">{document.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Word documents cannot be rendered inline in the browser. Download to print.
                </p>
              </div>
              <a
                href={previewSrc}
                download={document.name}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                <Download className="size-4" aria-hidden="true" />
                Download file
              </a>
            </div>
          ) : (
            <div className="flex h-44 items-center justify-center text-sm text-muted-foreground">
              No file attached to preview.
            </div>
          )}
        </div>

        {previewSrc ? (
          <div className="flex justify-end gap-2">
            <a
              href={previewSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary/60"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              Open in new tab
            </a>
            <a
              href={previewSrc}
              download={document.name}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download
            </a>
          </div>
        ) : null}

        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Temporary private access only. This document is automatically deleted according to
          the shop&apos;s configured retention policy.
        </p>
      </DialogContent>
    </Dialog>
  )
}
