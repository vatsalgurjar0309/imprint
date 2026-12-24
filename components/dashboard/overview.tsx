'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Check,
  CheckCircle2,
  Eye,
  Inbox,
  IndianRupee,
  ListOrdered,
  PackageCheck,
  RefreshCw,
  Search,
} from 'lucide-react'
import { StatCard } from '@/components/dashboard/stat-card'
import { OrderDetailsDialog } from '@/components/order-details-dialog'
import { StatusBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  EmptyState,
  PageHeader,
  Panel,
  PanelHeader,
} from '@/components/section'
import { formatCurrency, startOfDay } from '@/lib/format'
import { describePrintType } from '@/lib/pricing'
import type { Order, OrderStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const STATUS_OPTIONS: { value: 'all' | OrderStatus; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'new', label: 'New' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'printing', label: 'Printing' },
  { value: 'ready', label: 'Ready for pickup' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
]

function greetingFor(hour: number): string {
  if (hour < 12) return 'Good Morning'
  if (hour < 17) return 'Good Afternoon'
  return 'Good Evening'
}

export function DashboardOverview() {
  const { shop, orders, now, acceptOrder, isRefreshing, refreshOrders } = useStore()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [feedback, setFeedback] = useState('')

  const newOrders = orders.filter((order) => order.status === 'new')
  const queueOrders = orders.filter(
    (order) => order.status === 'accepted' || order.status === 'printing',
  )
  const readyOrders = orders.filter((order) => order.status === 'ready')
  const todayStart = startOfDay(now)
  const todayRevenue = orders
    .filter(
      (order) =>
        order.status === 'completed' &&
        order.completedAt !== undefined &&
        order.completedAt >= todayStart,
    )
    .reduce((total, order) => total + order.amount, 0)

  const query = search.trim().toLowerCase()
  const filteredOrders = orders
    .filter((order) => {
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter
      const matchesQuery =
        query.length === 0 ||
        order.id.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.document.name.toLowerCase().includes(query)
      return matchesStatus && matchesQuery
    })
    .sort((a, b) => b.createdAt - a.createdAt)

  const recentOrders = filteredOrders.slice(0, 8)

  const dateLabel = new Date(now).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  function handleAccept(order: Order) {
    acceptOrder(order.id)
    setFeedback(`Order ${order.id} accepted and moved to the printing queue.`)
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={greetingFor(new Date(now).getHours())}
        description={`${shop.name} · ${dateLabel}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isRefreshing}
              onClick={async () => {
                const res = await refreshOrders()
                if (res) {
                  setFeedback(
                    res.newCount > 0
                      ? `Refreshed · ${res.newCount} new order${res.newCount === 1 ? '' : 's'} waiting.`
                      : 'Orders are up to date.',
                  )
                }
              }}
              className="h-9 gap-1.5 px-3"
            >
              <RefreshCw
                className={cn('size-3.5', isRefreshing && 'animate-spin')}
                aria-hidden="true"
              />
              {isRefreshing ? 'Refreshing…' : 'Refresh orders'}
            </Button>
            {newOrders.length > 0 ? (
              <Link
                href="/dashboard/orders"
                className={cn(buttonVariants(), 'h-9 gap-2 px-3.5')}
              >
                <Inbox className="size-4" aria-hidden="true" />
                Review new orders ({newOrders.length})
              </Link>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="New Orders"
          value={String(newOrders.length)}
          hint="Waiting for your approval"
          icon={Inbox}
          tone="blue"
        />
        <StatCard
          label="Orders in Queue"
          value={String(queueOrders.length)}
          hint="Accepted or currently printing"
          icon={ListOrdered}
          tone="slate"
        />
        <StatCard
          label="Ready for Pickup"
          value={String(readyOrders.length)}
          hint="Printed and waiting to be collected"
          icon={PackageCheck}
          tone="green"
        />
        <StatCard
          label="Today's Revenue"
          value={formatCurrency(todayRevenue)}
          hint="From completed orders today"
          icon={IndianRupee}
          tone="amber"
        />
      </div>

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
          title="Recent Orders"
          description="The latest printing orders across your counter."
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
                  aria-label="Search recent orders"
                  className="h-9 bg-card pl-8"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as 'all' | OrderStatus)
                }
                aria-label="Filter recent orders by status"
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </>
          }
        />

        {recentOrders.length === 0 ? (
          <EmptyState
            icon={<Search className="size-5" aria-hidden="true" />}
            title="No orders match your search"
            description="Try a different order ID, customer name or file name, or clear the filters."
            action={
              <Button
                type="button"
                variant="outline"
                className="h-9 px-3.5"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('all')
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-border sm:hidden">
              {recentOrders.map((order) => (
                <li key={order.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {order.id}
                        </span>
                        <StatusBadge status={order.status} />
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-foreground">
                        {order.customerName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {order.document.name} · {describePrintType(order.preferences)} ·{' '}
                        {order.preferences.copies}{' '}
                        {order.preferences.copies === 1 ? 'copy' : 'copies'}
                      </p>
                    </div>
                    <span className="tabular shrink-0 text-sm font-semibold text-foreground">
                      {formatCurrency(order.amount)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    {order.status === 'new' ? (
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 flex-1 gap-1 px-2.5"
                        onClick={() => handleAccept(order)}
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        Accept
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 flex-1 gap-1.5 px-2.5"
                      onClick={() => setSelectedOrder(order)}
                    >
                      <Eye className="size-3.5" aria-hidden="true" />
                      View details
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium sm:pl-5">
                      Order ID
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium sm:table-cell">
                      Customer
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">
                      Pages
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium xl:table-cell">
                      Printing Type
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium xl:table-cell">
                      Copies
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      Amount
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium sm:pr-5">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-muted/40">
                      <td className="px-4 py-3 whitespace-nowrap sm:pl-5">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {order.id}
                        </span>
                      </td>
                      <td className="hidden px-3 py-3 sm:table-cell">
                        <span className="text-sm text-foreground">
                          {order.customerName}
                        </span>
                      </td>
                      <td className="tabular hidden px-3 py-3 text-sm text-foreground lg:table-cell">
                        {order.preferences.selectedPages}
                      </td>
                      <td className="hidden px-3 py-3 text-sm whitespace-nowrap text-muted-foreground xl:table-cell">
                        {describePrintType(order.preferences)}
                      </td>
                      <td className="tabular hidden px-3 py-3 text-sm text-foreground xl:table-cell">
                        {order.preferences.copies}
                      </td>
                      <td className="tabular px-3 py-3 text-right text-sm font-medium whitespace-nowrap text-foreground">
                        {formatCurrency(order.amount)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 sm:pr-5">
                        <div className="flex items-center justify-end gap-1">
                          {order.status === 'new' ? (
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 gap-1 px-2.5"
                              onClick={() => handleAccept(order)}
                            >
                              <Check className="size-3.5" aria-hidden="true" />
                              Accept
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
            <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-5">
              Showing {recentOrders.length} of {filteredOrders.length}{' '}
              {filteredOrders.length === 1 ? 'order' : 'orders'}
              {filteredOrders.length > recentOrders.length
                ? ' · Refine the search or filter to find older orders'
                : ''}
            </div>
          </>
        )}
      </Panel>

      <OrderDetailsDialog
        order={selectedOrder}
        open={!!selectedOrder}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null)
        }}
      />
    </div>
  )
}
