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
import { cn } from '@/lib/utils'

interface DocumentPreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  document: PrintDocument | null
  documents?: PrintDocument[]
  initialDocId?: string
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
  documents,
  initialDocId,
  orderId,
  previewEndpoint = '/api/owner/documents/preview',
  localFileUrl,
  preferences,
  customerName,
}: DocumentPreviewDialogProps) {
  const fileList = documents && documents.length > 0 ? documents : document ? [document] : []
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [loadingUrl, setLoadingUrl] = useState(false)
  const [urlError, setUrlError] = useState('')

  useEffect(() => {
    if (!open) return
    if (initialDocId && fileList.length > 0) {
      const idx = fileList.findIndex((d) => d.id === initialDocId)
      setSelectedIndex(idx >= 0 ? idx : 0)
    } else {
      setSelectedIndex(0)
    }
  }, [open, initialDocId, orderId])

  const activeDoc = fileList[selectedIndex] ?? document ?? null

  useEffect(() => {
    if (!open || !orderId || localFileUrl || !activeDoc) {
      setSignedUrl(null)
      setUrlError('')
      setLoadingUrl(false)
      return
    }

    if (activeDoc.deletedAt) {
      setSignedUrl(null)
      setUrlError('This file has been permanently deleted from shop storage.')
      setLoadingUrl(false)
      return
    }

    let cancelled = false
    setLoadingUrl(true)
    setUrlError('')

    const query = new URLSearchParams({ orderNumber: orderId })
    if (activeDoc.id) query.set('docId', activeDoc.id)

    fetch(`${previewEndpoint}?${query.toString()}`, {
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
  }, [open, orderId, previewEndpoint, localFileUrl, activeDoc?.id, activeDoc?.deletedAt])

  if (!activeDoc) return null

  const paper = preferences ? PAPER_LABELS[preferences.paper] : null
  const previewSrc = localFileUrl || signedUrl
  const ext = fileExtension(activeDoc.name)
  const isImage = isImageFile(activeDoc.name)
  const isPdf = ext === 'pdf'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-start gap-2 pr-6 text-[15px] leading-snug">
            <FileText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="break-all">{activeDoc.name}</span>
          </DialogTitle>
          <DialogDescription>
            {activeDoc.pages} {activeDoc.pages === 1 ? 'page' : 'pages'} ·{' '}
            {formatFileSize(activeDoc.sizeKb)}
            {customerName ? ` · Uploaded by ${customerName}` : ''}
          </DialogDescription>
        </DialogHeader>

        {fileList.length > 1 && !localFileUrl ? (
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Order files">
            {fileList.map((item, index) => {
              const active = index === selectedIndex
              return (
                <button
                  key={item.id ?? `${item.name}-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedIndex(index)}
                  className={cn(
                    'inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'border-primary bg-info-soft text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  <span className="truncate max-w-[180px]">{item.name}</span>
                  <span className="tabular opacity-75">({item.pages}p)</span>
                </button>
              )
            })}
          </div>
        ) : null}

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
                alt={activeDoc.name}
                className="max-h-[420px] rounded-md border border-border bg-card object-contain"
              />
            </div>
          ) : previewSrc && isPdf ? (
            <iframe
              src={previewSrc}
              title={`Preview of ${activeDoc.name}`}
              className="h-[420px] w-full rounded-md border border-border bg-card"
            />
          ) : previewSrc ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <FileText className="size-8 text-primary" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-foreground">{activeDoc.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Word documents cannot be rendered inline in the browser. Download to print.
                </p>
              </div>
              <a
                href={previewSrc}
                download={activeDoc.name}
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
              download={activeDoc.name}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download
            </a>
          </div>
        ) : null}

        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Temporary private access only. Files are permanently deleted according to the
          shop&apos;s retention policy.
        </p>
      </DialogContent>
    </Dialog>
  )
}
