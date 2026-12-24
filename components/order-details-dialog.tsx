'use client'

import { FileText, Printer } from 'lucide-react'
import { DocumentPreviewDialog } from '@/components/document-preview-dialog'
import { useState } from 'react'
import { OrderTimeline } from '@/components/order-timeline'
import { PaymentBadge, StatusBadge } from '@/components/status-badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatCurrency, formatDateTime, formatFileSize, formatPhone } from '@/lib/format'
import { describePreferences } from '@/lib/pricing'
import type { Order } from '@/lib/types'

function PriceLine({
  label,
  detail,
  value,
}: {
  label: string
  detail: string
  value: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <div>
        <p className="text-sm text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      <p className="tabular shrink-0 text-sm font-medium text-foreground">{value}</p>
    </div>
  )
}

export function OrderDetailsDialog({
  order,
  open,
  onOpenChange,
  previewEndpoint,
}: {
  order: Order | null
  open: boolean
  onOpenChange: (open: boolean) => void
  previewEndpoint?: string
}) {
  const [previewOpen, setPreviewOpen] = useState(false)

  if (!order) return null

  const { preferences, breakdown, document } = order
  const totalPages = preferences.selectedPages * preferences.copies

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-foreground">
                {order.id}
              </span>
              <StatusBadge status={order.status} />
              {order.priority === 'urgent' ? (
                <span className="inline-flex h-6 items-center rounded-full border border-destructive/20 bg-danger-soft px-2.5 text-xs font-medium text-destructive">
                  Urgent
                </span>
              ) : null}
            </DialogTitle>
            <DialogDescription>
              {order.customerName} · {formatPhone(order.customerPhone)} · Placed{' '}
              {formatDateTime(order.createdAt)}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3.5">
            <FileText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium break-all text-foreground">
                {document.name}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {formatFileSize(document.sizeKb)} · {describePreferences(preferences)} ·{' '}
                {preferences.copies} {preferences.copies === 1 ? 'copy' : 'copies'}
                {preferences.pageSelection === 'custom'
                  ? ` · Pages ${preferences.pageRange} (${preferences.selectedPages} of ${document.pages})`
                  : ` · All ${document.pages} pages`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Preview
            </button>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Pages printed</dt>
              <dd className="tabular mt-0.5 text-sm font-medium text-foreground">
                {totalPages}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Assigned machine</dt>
              <dd className="mt-0.5 text-sm font-medium text-foreground">
                {order.machine ?? 'Not assigned'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Payment</dt>
              <dd className="mt-1">
                <PaymentBadge payment={order.payment} />
              </dd>
            </div>
          </dl>

          <div className="rounded-lg border border-border p-3.5">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Price breakdown
            </p>
            <div className="mt-1.5">
              <PriceLine
                label={preferences.color === 'bw' ? 'Black & White printing' : 'Colour printing'}
                detail={`${breakdown.sheetsTotal} sheets × ${formatCurrency(breakdown.ratePerSheet)}`}
                value={formatCurrency(breakdown.printCost)}
              />
              {breakdown.paperCost > 0 ? (
                <PriceLine
                  label={`${preferences.paper.toUpperCase()} paper surcharge`}
                  detail={`${breakdown.sheetsTotal} sheets × ${formatCurrency(breakdown.paperRate)}`}
                  value={formatCurrency(breakdown.paperCost)}
                />
              ) : null}
              {breakdown.stapleCost > 0 ? (
                <PriceLine
                  label="Stapling"
                  detail={`${preferences.copies} copies`}
                  value={formatCurrency(breakdown.stapleCost)}
                />
              ) : null}
              {breakdown.serviceCharge > 0 ? (
                <PriceLine
                  label="Service charge"
                  detail="Per order"
                  value={formatCurrency(breakdown.serviceCharge)}
                />
              ) : null}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2.5">
              <p className="text-sm font-semibold text-foreground">Total amount</p>
              <p className="tabular text-base font-semibold text-foreground">
                {formatCurrency(order.amount)}
              </p>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Progress
            </p>
            <OrderTimeline order={order} />
          </div>
        </DialogContent>
      </Dialog>

      <DocumentPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        orderId={order.id}
        previewEndpoint={previewEndpoint}
        document={document}
        preferences={preferences}
        customerName={order.customerName}
      />
    </>
  )
}
