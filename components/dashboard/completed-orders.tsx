'use client'

import { useState } from 'react'
import {
  CheckCircle2,
  Eye,
  IndianRupee,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react'
import { TwoStepDeleteDialog } from '@/components/dashboard/two-step-delete-dialog'
import { OrderDetailsDialog } from '@/components/order-details-dialog'
import { PaymentBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState, PageHeader, Panel, PanelHeader } from '@/components/section'
import { formatCurrency, formatDate } from '@/lib/format'
import type { Order, PaymentStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

type ListView = 'completed' | 'rejected'

export function CompletedOrders() {
  const { orders, setPayment, ownerMode, refreshOrders } = useStore()
  const [view, setView] = useState<ListView>('completed')
  const [search, setSearch] = useState('')
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [deleteTargetOrder, setDeleteTargetOrder] = useState<Order | null>(null)
  const [deletingOrderFiles, setDeletingOrderFiles] = useState(false)
  const [feedback, setFeedback] = useState('')

  const completedOrders = orders
    .filter((order) => order.status === 'completed')
    .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt))

  const rejectedOrders = orders
    .filter((order) => order.status === 'rejected')
    .sort((a, b) => (b.rejectedAt ?? b.createdAt) - (a.rejectedAt ?? a.createdAt))

  const query = search.trim().toLowerCase()
  const matchesQuery = (order: Order) =>
    query.length === 0 ||
    order.id.toLowerCase().includes(query) ||
    order.customerName.toLowerCase().includes(query) ||
    order.document.name.toLowerCase().includes(query)

  const filteredCompleted = completedOrders.filter(
    (order) =>
      matchesQuery(order) &&
      (paymentFilter === 'all' || order.payment === paymentFilter),
  )
  const filteredRejected = rejectedOrders.filter(matchesQuery)

  const filtered = view === 'completed' ? filteredCompleted : filteredRejected
  const totalAmount = filteredCompleted.reduce((total, order) => total + order.amount, 0)
  const unpaidCount = filteredCompleted.filter((order) => order.payment === 'unpaid').length

  function handleMarkPaid(order: Order) {
    setPayment(order.id, 'paid')
    setFeedback(`Payment for order ${order.id} marked as paid.`)
  }

  async function confirmDeleteOrderFiles() {
    if (!deleteTargetOrder) return
    setDeletingOrderFiles(true)
    try {
      const res = await fetch('/api/owner/documents/purge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'order', orderNumber: deleteTargetOrder.id }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback(json.error || `Could not delete files for ${deleteTargetOrder.id}.`)
        return
      }
      setFeedback(`Files for order ${deleteTargetOrder.id} permanently deleted. Customer & billing records preserved.`)
      setDeleteTargetOrder(null)
      await refreshOrders()
    } catch {
      setFeedback(`Network error while deleting files for ${deleteTargetOrder.id}.`)
    } finally {
      setDeletingOrderFiles(false)
    }
  }

  function clearFilters() {
    setSearch('')
    setPaymentFilter('all')
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Completed Orders"
        description="Finished print jobs, their payment status and rejected orders."
        actions={
          <div
            className="inline-flex rounded-lg border border-border bg-card p-0.5"
            role="group"
            aria-label="Choose order list"
          >
            {(
              [
                { value: 'completed', label: `Completed (${completedOrders.length})` },
                { value: 'rejected', label: `Rejected (${rejectedOrders.length})` },
              ] as { value: ListView; label: string }[]
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={view === item.value}
                onClick={() => {
                  setView(item.value)
                  setFeedback('')
                }}
                className={cn(
                  'inline-flex h-8 items-center rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  view === item.value
                    ? 'bg-info-soft text-accent-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-success/25 bg-success-soft px-3.5 py-2.5 text-sm font-medium text-success"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          {feedback}
        </div>
      ) : null}

      <Panel>
        <PanelHeader
          title={view === 'completed' ? 'Completed orders' : 'Rejected orders'}
          description={
            view === 'completed'
              ? 'Orders handed over to customers.'
              : 'Orders that were not accepted, with the reason shown to the customer.'
          }
          actions={
            <>
              <div className="relative w-full sm:w-56">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search order, customer, file"
                  aria-label="Search orders"
                  className="h-9 bg-card pl-8"
                />
              </div>
              {view === 'completed' ? (
                <select
                  value={paymentFilter}
                  onChange={(event) =>
                    setPaymentFilter(event.target.value as 'all' | PaymentStatus)
                  }
                  aria-label="Filter by payment status"
                  className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="all">All payments</option>
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid</option>
                </select>
              ) : null}
            </>
          }
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="size-5" aria-hidden="true" />}
            title="No orders found"
            description="Try a different search or clear the filters."
            action={
              <Button
                type="button"
                variant="outline"
                className="h-9 px-3.5"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            }
          />
        ) : view === 'completed' ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium sm:pl-5">
                      Order ID
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium sm:table-cell">
                      Customer
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">
                      Completion Date
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      Total Amount
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Payment Status
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium sm:pr-5">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredCompleted.map((order) => (
                    <tr key={order.id} className="hover:bg-muted/40">
                      <td className="px-4 py-3 whitespace-nowrap sm:pl-5">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {order.id}
                        </span>
                        <p className="mt-0.5 max-w-32 truncate text-xs text-muted-foreground">
                          {order.document.name}
                        </p>
                      </td>
                      <td className="hidden px-3 py-3 text-sm text-foreground sm:table-cell">
                        {order.customerName}
                      </td>
                      <td className="hidden px-3 py-3 text-sm whitespace-nowrap text-muted-foreground md:table-cell">
                        {formatDate(order.completedAt ?? order.createdAt)}
                      </td>
                      <td className="tabular px-3 py-3 text-right text-sm font-medium whitespace-nowrap text-foreground">
                        {formatCurrency(order.amount)}
                      </td>
                      <td className="px-3 py-3">
                        <PaymentBadge payment={order.payment} />
                      </td>
                      <td className="px-4 py-3 sm:pr-5">
                        <div className="flex items-center justify-end gap-1">
                          {order.payment === 'unpaid' ? (
                            <Button
                              type="button"
                              size="sm"
                              aria-label={`Mark order ${order.id} as paid`}
                              className="h-7 gap-1 px-2 sm:px-2.5"
                              onClick={() => handleMarkPaid(order)}
                            >
                              <IndianRupee className="size-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">Mark Paid</span>
                            </Button>
                          ) : null}
                          {ownerMode && !order.document.deletedAt ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              title="Delete files permanently"
                              aria-label={`Delete files permanently for ${order.id}`}
                              onClick={() => setDeleteTargetOrder(order)}
                              className="text-muted-foreground hover:bg-danger-soft hover:text-destructive"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`View details for ${order.id}`}
                            onClick={() => setSelectedOrder(order)}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-1 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span>
                Showing {filteredCompleted.length} of {completedOrders.length} completed
                orders
              </span>
              <span className="tabular">
                Total value {formatCurrency(totalAmount)} · {unpaidCount} unpaid
              </span>
            </div>
          </>
        ) : (
          <ul className="divide-y divide-border">
            {filteredRejected.map((order) => (
              <li
                key={order.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-destructive">
                    <XCircle className="size-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium text-foreground">
                        {order.id}
                      </span>
                      <span className="text-sm text-foreground">{order.customerName}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(order.rejectedAt ?? order.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm break-all text-foreground">
                      {order.document.name}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-destructive">
                      {order.rejectionReason ?? 'Rejected by shop'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                  <span className="tabular text-sm font-medium text-foreground">
                    {formatCurrency(order.amount)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 px-2.5"
                    onClick={() => setSelectedOrder(order)}
                  >
                    <Eye className="size-3.5" aria-hidden="true" />
                    View
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <OrderDetailsDialog
        order={selectedOrder}
        open={!!selectedOrder}
        allowPermanentDelete={ownerMode}
        onFilesDeleted={() => void refreshOrders()}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null)
        }}
      />

      <TwoStepDeleteDialog
        open={!!deleteTargetOrder}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetOrder(null)
        }}
        title={`Delete files for order ${deleteTargetOrder?.id ?? ''}`}
        description={`Delete uploaded customer files for ${deleteTargetOrder?.customerName ?? 'this customer'} (${deleteTargetOrder?.document.name ?? ''}).`}
        confirmSummary={`All uploaded files for ${deleteTargetOrder?.id ?? ''} will be permanently erased from Supabase Storage. Customer details remain intact.`}
        busy={deletingOrderFiles}
        onConfirm={confirmDeleteOrderFiles}
      />
    </div>
  )
}
