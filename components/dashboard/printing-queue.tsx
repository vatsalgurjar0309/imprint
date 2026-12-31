'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  Eye,
  FileText,
  Flag,
  ListOrdered,
  PackageCheck,
  Printer,
} from 'lucide-react'
import { PrintJobDialog } from '@/components/dashboard/print-job-dialog'
import { OrderDetailsDialog } from '@/components/order-details-dialog'
import { PriorityBadge, StatusBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import { EmptyState, PageHeader, Panel } from '@/components/section'
import { MACHINES } from '@/lib/mock-data'
import { PAPER_LABELS } from '@/lib/pricing'
import type { Order, OrderStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

type QueueFilter = 'all' | 'bw' | 'color' | 'single' | 'double' | 'urgent'
type ActiveStatus = Extract<OrderStatus, 'accepted' | 'printing' | 'ready'>

const FILTERS: { value: QueueFilter; label: string }[] = [
  { value: 'all', label: 'All jobs' },
  { value: 'bw', label: 'Black & White' },
  { value: 'color', label: 'Colour' },
  { value: 'single', label: 'Single-sided' },
  { value: 'double', label: 'Double-sided' },
  { value: 'urgent', label: 'Urgent' },
]

const NEXT_ACTION: Record<
  ActiveStatus,
  {
    next: Extract<OrderStatus, 'printing' | 'ready' | 'completed'>
    label: string
    icon: typeof Printer
  }
> = {
  accepted: { next: 'printing', label: 'Start Printing', icon: Printer },
  printing: { next: 'ready', label: 'Mark Ready for Pickup', icon: PackageCheck },
  ready: { next: 'completed', label: 'Mark Completed', icon: CheckCircle2 },
}

function matchesFilter(order: Order, filter: QueueFilter): boolean {
  switch (filter) {
    case 'bw':
      return order.preferences.color === 'bw'
    case 'color':
      return order.preferences.color === 'color'
    case 'single':
      return order.preferences.sides === 'single'
    case 'double':
      return order.preferences.sides === 'double'
    case 'urgent':
      return order.priority === 'urgent'
    default:
      return true
  }
}

export function PrintingQueue() {
  const { orders, updateStatus, setMachine, togglePriority, refreshOrders } = useStore()
  const [filter, setFilter] = useState<QueueFilter>('all')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [printOrder, setPrintOrder] = useState<Order | null>(null)
  const [feedback, setFeedback] = useState<{
    text: string
    actionHref?: string
    actionLabel?: string
  } | null>(null)

  const queueOrders = orders
    .filter(
      (order) =>
        order.status === 'accepted' ||
        order.status === 'printing' ||
        order.status === 'ready',
    )
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority === 'urgent' ? -1 : 1
      return a.createdAt - b.createdAt
    })

  const visibleOrders = queueOrders.filter((order) => matchesFilter(order, filter))

  const counts: Record<QueueFilter, number> = {
    all: queueOrders.length,
    bw: queueOrders.filter((order) => matchesFilter(order, 'bw')).length,
    color: queueOrders.filter((order) => matchesFilter(order, 'color')).length,
    single: queueOrders.filter((order) => matchesFilter(order, 'single')).length,
    double: queueOrders.filter((order) => matchesFilter(order, 'double')).length,
    urgent: queueOrders.filter((order) => matchesFilter(order, 'urgent')).length,
  }

  const printingCount = queueOrders.filter((order) => order.status === 'printing').length
  const acceptedCount = queueOrders.filter((order) => order.status === 'accepted').length
  const readyCount = queueOrders.filter((order) => order.status === 'ready').length

  function advance(order: Order) {
    if (order.status === 'new' || order.status === 'completed' || order.status === 'rejected') {
      return
    }
    const action = NEXT_ACTION[order.status]
    updateStatus(order.id, action.next)

    if (action.next === 'printing') {
      setFeedback({
        text: `Order ${order.id} is now printing on machine ${order.machine ?? 'M1'}.`,
      })
    } else if (action.next === 'ready') {
      setFeedback({
        text: `Order ${order.id} is ready for pickup. The customer can see this on the tracking page.`,
      })
    } else {
      setFeedback({
        text: `Order ${order.id} completed. It has moved to Completed Orders.`,
        actionHref: '/dashboard/completed',
        actionLabel: 'View Completed Orders',
      })
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Printing Queue"
        description={`${printingCount} printing · ${acceptedCount} accepted · ${readyCount} ready for pickup. Update each job as it moves through the shop.`}
      />

      {feedback ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg border border-success/25 bg-success-soft px-3.5 py-2.5 text-sm font-medium text-success sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {feedback.text}
          </span>
          {feedback.actionHref ? (
            <Link
              href={feedback.actionHref}
              className="shrink-0 text-xs font-semibold underline underline-offset-2 hover:text-success/80"
            >
              {feedback.actionLabel}
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter printing queue">
        {FILTERS.map((item) => {
          const active = filter === item.value
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.value)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                active
                  ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                  : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
              )}
            >
              {item.label}
              <span className="tabular text-[11px] opacity-75">{counts[item.value]}</span>
            </button>
          )
        })}
      </div>

      <Panel>
        {visibleOrders.length === 0 ? (
          <EmptyState
            icon={<ListOrdered className="size-5" aria-hidden="true" />}
            title={filter === 'all' ? 'The printing queue is empty' : 'No orders match this filter'}
            description={
              filter === 'all'
                ? 'Accept incoming orders from the New Orders page and they will appear here.'
                : 'Try another filter to see the rest of the active jobs.'
            }
            action={
              filter === 'all' ? (
                <Link
                  href="/dashboard/orders"
                  className={cn(buttonVariants(), 'h-9 px-3.5')}
                >
                  Review new orders
                </Link>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-3.5"
                  onClick={() => setFilter('all')}
                >
                  Show all jobs
                </Button>
              )
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {visibleOrders.map((order) => {
              const { preferences } = order
              const status = order.status as ActiveStatus
              const action = NEXT_ACTION[status]
              const ActionIcon = action.icon
              const urgent = order.priority === 'urgent'

              const requirement = [
                `${preferences.selectedPages} ${preferences.selectedPages === 1 ? 'page' : 'pages'}`,
                `${preferences.copies} ${preferences.copies === 1 ? 'copy' : 'copies'}`,
                preferences.color === 'bw' ? 'Black & White' : 'Colour',
                preferences.sides === 'single' ? 'Single-sided' : 'Double-sided',
                PAPER_LABELS[preferences.paper],
                ...(preferences.staple ? ['Stapled'] : []),
                ...(preferences.collate && preferences.copies > 1 ? ['Collated'] : []),
              ].join(' · ')

              return (
                <li key={order.id} className="p-4 sm:px-5 sm:py-4">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-lg',
                          order.status === 'printing' && 'bg-info-soft text-primary',
                          order.status === 'ready' && 'bg-success-soft text-success',
                          order.status === 'accepted' && 'bg-secondary text-secondary-foreground',
                        )}
                      >
                        <FileText className="size-4.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-foreground">
                            {order.id}
                          </span>
                          <StatusBadge status={order.status} />
                          <PriorityBadge priority={order.priority} />
                        </div>
                        <p className="mt-1.5 text-sm font-medium break-all text-foreground">
                          {order.document.name}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {requirement}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          for {order.customerName}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor={`machine-${order.id}`}
                          className="text-xs text-muted-foreground"
                        >
                          Machine
                        </label>
                        <select
                          id={`machine-${order.id}`}
                          value={order.machine ?? MACHINES[0]}
                          onChange={(event) => setMachine(order.id, event.target.value)}
                          className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          {MACHINES.map((machine) => (
                            <option key={machine} value={machine}>
                              {machine}
                            </option>
                          ))}
                        </select>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-pressed={urgent}
                        onClick={() => togglePriority(order.id)}
                        className={cn(
                          'h-9 gap-1.5 px-2.5',
                          urgent
                            ? 'border-destructive/30 bg-danger-soft text-destructive hover:bg-danger-soft hover:text-destructive'
                            : 'text-muted-foreground',
                        )}
                      >
                        <Flag className="size-3.5" aria-hidden="true" />
                        {urgent ? 'Urgent' : 'Normal'}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 gap-1.5 px-3"
                        onClick={() => setPrintOrder(order)}
                      >
                        <Printer className="size-3.5" aria-hidden="true" />
                        Print
                      </Button>

                      <Button
                        type="button"
                        className="h-9 gap-1.5 px-3.5"
                        onClick={() => advance(order)}
                      >
                        <ActionIcon className="size-4" aria-hidden="true" />
                        {action.label}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`View details for ${order.id}`}
                        onClick={() => setSelectedOrder(order)}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <Eye className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <OrderDetailsDialog
        order={selectedOrder}
        open={!!selectedOrder}
        allowPermanentDelete
        onFilesDeleted={() => void refreshOrders()}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null)
        }}
      />

      <PrintJobDialog
        order={printOrder}
        open={!!printOrder}
        onOpenChange={(open) => {
          if (!open) setPrintOrder(null)
        }}
        onStartPrinting={(orderId) => updateStatus(orderId, 'printing')}
      />
    </div>
  )
}
