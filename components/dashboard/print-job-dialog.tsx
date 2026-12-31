'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Download, Loader2, Printer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { PAPER_LABELS } from '@/lib/pricing'
import type { Order } from '@/lib/types'

interface PrintJobDialogProps {
  order: Order | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onStartPrinting?: (orderId: string) => void
}

export function PrintJobDialog({
  order,
  open,
  onOpenChange,
  onStartPrinting,
}: PrintJobDialogProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copiesBaked, setCopiesBaked] = useState(true)
  const [outputPages, setOutputPages] = useState<number | null>(null)
  const [skippedFiles, setSkippedFiles] = useState<string | null>(null)
  const [autoTriggered, setAutoTriggered] = useState(false)

  useEffect(() => {
    if (!open || !order) {
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return null
      })
      setError('')
      setLoading(false)
      setAutoTriggered(false)
      return
    }

    let cancelled = false
    let createdObjectUrl: string | null = null
    setLoading(true)
    setError('')
    setSkippedFiles(null)

    fetch(`/api/owner/documents/print?orderNumber=${encodeURIComponent(order.id)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) {
          const json = await res.json().catch(() => ({}))
          throw new Error(json.error || 'Could not prepare print job.')
        }
        const baked = res.headers.get('X-Print-Copies-Baked') !== 'false'
        const pagesHdr = Number(res.headers.get('X-Print-Output-Pages') ?? 0)
        const skipped = res.headers.get('X-Print-Skipped-Files')
        const blob = await res.blob()
        createdObjectUrl = URL.createObjectURL(blob)

        if (!cancelled) {
          setCopiesBaked(baked)
          setOutputPages(pagesHdr > 0 ? pagesHdr : null)
          setSkippedFiles(skipped)
          setPdfUrl(createdObjectUrl)
        } else {
          URL.revokeObjectURL(createdObjectUrl)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to prepare print job.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl)
    }
  }, [open, order])

  if (!order) return null

  const { preferences } = order
  const paperLabel = PAPER_LABELS[preferences.paper]

  function triggerBrowserPrint() {
    try {
      const win = iframeRef.current?.contentWindow
      if (win) {
        win.focus()
        win.print()
        if (onStartPrinting && order && order.status === 'accepted') {
          onStartPrinting(order.id)
        }
        return
      }
    } catch {
      // Fallback: open PDF directly in new tab where user can press Ctrl+P
    }
    if (pdfUrl) {
      window.open(pdfUrl, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <Printer className="size-4.5 text-primary" aria-hidden="true" />
            <span>Print Job · {order.id}</span>
          </DialogTitle>
          <DialogDescription>
            {order.customerName} · {paperLabel} ·{' '}
            {preferences.color === 'bw' ? 'Black & White' : 'Colour'} ·{' '}
            {preferences.sides === 'single' ? 'Single-sided' : 'Double-sided'} ·{' '}
            {preferences.copies} {preferences.copies === 1 ? 'copy' : 'copies'}
          </DialogDescription>
        </DialogHeader>

        {/* Pre-applied vs hardware printer checklist */}
        <div className="rounded-lg border border-primary/25 bg-info-soft p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="bg-card">
              Pages: {preferences.pageSelection === 'custom' ? preferences.pageRange : 'All'}
              {outputPages ? ` (${outputPages} output pages ready)` : ''}
            </Badge>
            <Badge variant="secondary" className="bg-card">
              Paper: {paperLabel} (pre-sized)
            </Badge>
            <Badge variant="secondary" className="bg-card">
              {copiesBaked
                ? `Copies (${preferences.copies}) pre-included`
                : `Set Copies = ${preferences.copies} in dialog`}
            </Badge>
            <Badge
              variant="secondary"
              className="border-warning/40 bg-warning-soft text-warning"
            >
              Set in printer popup: {preferences.color === 'bw' ? 'Black & White' : 'Colour'} ·{' '}
              {preferences.sides === 'double' ? 'Two-sided' : 'One-sided'}
              {order.machine ? ` · ${order.machine}` : ''}
            </Badge>
          </div>
          {skippedFiles ? (
            <p className="mt-2 flex items-start gap-1.5 text-warning">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Word file(s) skipped from PDF merge ({skippedFiles}) — download from Details to
              open in MS Word.
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-border bg-muted p-2">
          {loading ? (
            <div className="flex h-72 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              Preparing pages &amp; paper layout…
            </div>
          ) : error ? (
            <div className="flex h-56 flex-col items-center justify-center gap-2 px-4 text-center text-sm text-muted-foreground">
              <AlertCircle className="size-6 text-destructive" aria-hidden="true" />
              <p className="font-medium text-foreground">Print preview unavailable</p>
              <p className="text-xs">{error}</p>
            </div>
          ) : pdfUrl ? (
            <iframe
              ref={iframeRef}
              src={pdfUrl}
              title={`Print preview for ${order.id}`}
              onLoad={() => {
                if (!autoTriggered) {
                  setAutoTriggered(true)
                  window.setTimeout(triggerBrowserPrint, 250)
                }
              }}
              style={{
                filter: preferences.color === 'bw' ? 'grayscale(100%)' : undefined,
              }}
              className="h-[430px] w-full rounded-md border border-border bg-card"
            />
          ) : null}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
          {pdfUrl ? (
            <a
              href={pdfUrl}
              download={`${order.id}-print-ready.pdf`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download Print-Ready PDF
            </a>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            {pdfUrl ? (
              <Button
                type="button"
                onClick={triggerBrowserPrint}
                className="gap-1.5"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Open Print Dialog
              </Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
