'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, CheckCircle2, Eye, FileText, Inbox, Printer, RefreshCw, X } from 'lucide-react'
import { PrintJobDialog } from '@/components/dashboard/print-job-dialog'
import { DocumentPreviewDialog } from '@/components/document-preview-dialog'
import { PriorityBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState, PageHeader, Panel } from '@/components/section'
import {
  formatCurrency,
  formatFileSize,
  formatPhone,
  relativeTime,
} from '@/lib/format'
import { PAPER_LABELS } from '@/lib/pricing'
import type { Order } from '@/lib/types'
import { cn } from '@/lib/utils'

const REJECT_REASONS = [
  'Document is unclear or unreadable',
  'Document is password protected',
  'Colour printing is unavailable right now',
  'Shop is too busy to complete this order',
  'These printing options are not available',
  'Other reason',
]

export function NewOrders() {
  const { shop, orders, now, acceptOrder, rejectOrder, isRefreshing, refreshOrders } = useStore()
  const [feedback, setFeedback] = useState('')
  const [previewOrder, setPreviewOrder] = useState<Order | null>(null)
  const [printOrder, setPrintOrder] = useState<Order | null>(null)
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null)
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0])
  const [rejectNote, setRejectNote] = useState('')

  const newOrders = orders
    .filter((order) => order.status === 'new')
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority === 'urgent' ? -1 : 1
      return a.createdAt - b.createdAt
    })

  function handleAccept(order: Order) {
    acceptOrder(order.id)
    setFeedback(
      `Order ${order.id} accepted and assigned to a machine. It is now in the printing queue.`,
    )
  }

  function openReject(order: Order) {
    setRejectTarget(order)
    setRejectReason(REJECT_REASONS[0])
    setRejectNote('')
  }

  function confirmReject() {
    if (!rejectTarget) return
    const reason = [rejectReason, rejectNote.trim()].filter(Boolean).join(' — ')
    setFeedback(
      `Order ${rejectTarget.id} rejected. The customer will see the reason when tracking the order.`,
    )
    rejectOrder(rejectTarget.id, reason)
    setRejectTarget(null)
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="New Orders"
        description="Incoming printing orders waiting for your approval. Preview the document, then accept or reject."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isRefreshing}
              onClick={async () => {
                const res = await refreshOrders()
                if (res) {
                  setFeedback(
                    `Checked for new orders · ${res.newCount} waiting.`,
                  )
                }
              }}
              className="h-9 gap-1.5 px-3"
            >
              <RefreshCw
                className={cn('size-3.5', isRefreshing && 'animate-spin')}
                aria-hidden="true"
              />
              {isRefreshing ? 'Checking…' : 'Refresh'}
            </Button>
            <span className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground">
              {newOrders.length} waiting
            </span>
          </div>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg border border-success/25 bg-success-soft px-3.5 py-2.5 text-sm font-medium text-success sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {feedback}
          </span>
          <Link
            href="/dashboard/queue"
            className="shrink-0 text-xs font-semibold underline underline-offset-2 hover:text-success/80"
          >
            Go to Printing Queue
          </Link>
        </div>
      ) : null}

      {newOrders.length === 0 ? (
        <Panel>
          <EmptyState
            icon={<Inbox className="size-5" aria-hidden="true" />}
            title="No new orders right now"
            description="When a customer submits an order from your QR ordering page, it will appear here for approval."
            action={
              <Link
                href={`/shop/${shop.slug}`}
                className={cn(buttonVariants({ variant: 'outline' }), 'h-9 px-3.5')}
              >
                Open customer ordering page
              </Link>
            }
          />
        </Panel>
      ) : (
        <ul className="flex flex-col gap-4">
          {newOrders.map((order) => {
            const { preferences } = order
            const chips = [
              preferences.color === 'bw' ? 'Black & White' : 'Colour',
              preferences.sides === 'single' ? 'Single-sided' : 'Double-sided',
              PAPER_LABELS[preferences.paper],
              `${preferences.copies} ${preferences.copies === 1 ? 'copy' : 'copies'}`,
              preferences.pageSelection === 'custom'
                ? `Pages ${preferences.pageRange} (${preferences.selectedPages})`
                : 'All pages',
              ...(preferences.staple ? ['Stapled'] : []),
              ...(preferences.collate && preferences.copies > 1 ? ['Collated'] : []),
            ]

            return (
              <li key={order.id}>
                <Panel className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {order.id}
                      </span>
                      <PriorityBadge priority={order.priority} />
                      <span className="text-xs text-muted-foreground">
                        Submitted {relativeTime(order.createdAt, now)}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-xs text-muted-foreground">Estimated</span>
                      <span className="tabular text-base font-semibold text-foreground">
                        {formatCurrency(order.amount)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                          <FileText className="size-4.5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium break-all text-foreground">
                            {order.document.name}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {order.document.pages}{' '}
                            {order.document.pages === 1 ? 'page' : 'pages'} ·{' '}
                            {formatFileSize(order.document.sizeKb)} · for{' '}
                            {order.customerName} ({formatPhone(order.customerPhone)})
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {chips.map((chip) => (
                          <span
                            key={chip}
                            className="inline-flex h-6 items-center rounded-md border border-border bg-muted/60 px-2 text-xs font-medium text-foreground"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
                      <Button
                        type="button"
                        className="h-9 gap-1.5 px-3.5"
                        onClick={() => handleAccept(order)}
                      >
                        <Check className="size-4" aria-hidden="true" />
                        Accept Order
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 gap-1.5 px-3.5"
                        onClick={() => setPreviewOrder(order)}
                      >
                        <Eye className="size-4" aria-hidden="true" />
                        Preview Document
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 gap-1.5 px-3.5"
                        onClick={() => setPrintOrder(order)}
                      >
                        <Printer className="size-4" aria-hidden="true" />
                        Print Job
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 gap-1.5 border-destructive/30 px-3.5 text-destructive hover:bg-danger-soft hover:text-destructive"
                        onClick={() => openReject(order)}
                      >
                        <X className="size-4" aria-hidden="true" />
                        Reject Order
                      </Button>
                    </div>
                  </div>
                </Panel>
              </li>
            )
          })}
        </ul>
      )}

      <DocumentPreviewDialog
        open={!!previewOrder}
        onOpenChange={(open) => {
          if (!open) setPreviewOrder(null)
        }}
        orderId={previewOrder?.id}
        document={previewOrder?.document ?? null}
        documents={previewOrder?.documents}
        preferences={previewOrder?.preferences}
        customerName={previewOrder?.customerName}
      />

      <PrintJobDialog
        order={printOrder}
        open={!!printOrder}
        onOpenChange={(open) => {
          if (!open) setPrintOrder(null)
        }}
      />

      <Dialog
        open={!!rejectTarget}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject order {rejectTarget?.id}</DialogTitle>
            <DialogDescription>
              The reason is shown to the customer on their order tracking page.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reject-reason"
                className="text-sm font-medium text-foreground"
              >
                Reason
              </label>
              <select
                id="reject-reason"
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                className="h-10 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {REJECT_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reject-note" className="text-sm font-medium text-foreground">
                Additional note <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Textarea
                id="reject-note"
                rows={3}
                maxLength={200}
                value={rejectNote}
                onChange={(event) => setRejectNote(event.target.value)}
                placeholder="e.g. Please upload a clearer scan and submit again."
                className="bg-card"
              />
            </div>
            {rejectTarget?.priority === 'urgent' ? (
              <p className="rounded-lg border border-warning/25 bg-warning-soft px-3 py-2 text-xs leading-relaxed text-warning">
                This order is marked urgent. The customer may be waiting at the counter.
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 px-3.5"
              onClick={() => setRejectTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-9 px-3.5"
              onClick={confirmReject}
            >
              Reject Order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
