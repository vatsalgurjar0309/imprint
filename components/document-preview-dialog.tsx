'use client'

import { FileText, Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatFileSize } from '@/lib/format'
import { PAPER_LABELS } from '@/lib/pricing'
import type { PrintDocument, PrintPreferences } from '@/lib/types'

interface DocumentPreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  document: PrintDocument | null
  preferences?: PrintPreferences | null
  customerName?: string
}

function displayTitle(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
}

export function DocumentPreviewDialog({
  open,
  onOpenChange,
  document,
  preferences,
  customerName,
}: DocumentPreviewDialogProps) {
  if (!document) return null

  const paper = preferences ? PAPER_LABELS[preferences.paper] : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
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

        <div className="flex flex-wrap gap-1.5">
          {preferences ? (
            <>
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
            </>
          ) : null}
        </div>

        <div className="rounded-lg border border-border bg-muted p-4 sm:p-6">
          <div className="mx-auto w-full max-w-sm rounded-sm border border-border bg-card p-5 shadow-[0_2px_10px_rgba(31,35,40,0.08)]">
            <p className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
              Page 1 preview
            </p>
            <h3 className="mt-2 text-base leading-snug font-semibold text-foreground">
              {displayTitle(document.name)}
            </h3>
            <div className="mt-3 flex flex-col gap-1.5" aria-hidden="true">
              <div className="h-1.5 w-full rounded-full bg-secondary" />
              <div className="h-1.5 w-[92%] rounded-full bg-secondary" />
              <div className="h-1.5 w-[78%] rounded-full bg-secondary" />
            </div>
            <div className="mt-4 flex flex-col gap-1.5" aria-hidden="true">
              <div className="h-1.5 w-[96%] rounded-full bg-secondary" />
              <div className="h-1.5 w-full rounded-full bg-secondary" />
              <div className="h-1.5 w-[88%] rounded-full bg-secondary" />
              <div className="h-1.5 w-[70%] rounded-full bg-secondary" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2" aria-hidden="true">
              <div className="flex flex-col gap-1.5 rounded-sm border border-border p-2">
                <div className="h-1.5 w-[65%] rounded-full bg-secondary" />
                <div className="h-1.5 w-full rounded-full bg-secondary" />
                <div className="h-1.5 w-[80%] rounded-full bg-secondary" />
              </div>
              <div className="flex flex-col gap-1.5 rounded-sm border border-border p-2">
                <div className="h-1.5 w-[70%] rounded-full bg-secondary" />
                <div className="h-1.5 w-[90%] rounded-full bg-secondary" />
                <div className="h-1.5 w-full rounded-full bg-secondary" />
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-1.5" aria-hidden="true">
              <div className="h-1.5 w-full rounded-full bg-secondary" />
              <div className="h-1.5 w-[84%] rounded-full bg-secondary" />
              <div className="h-1.5 w-[62%] rounded-full bg-secondary" />
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-border pt-2 text-[10px] text-muted-foreground">
              <span>{displayTitle(document.name).slice(0, 28)}</span>
              <span className="font-mono">1 / {document.pages}</span>
            </div>
          </div>
        </div>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          This is a sample preview for the prototype. In production, the shop sees
          this document temporarily and it is deleted as per the shop&apos;s retention
          policy.
        </p>
      </DialogContent>
    </Dialog>
  )
}
