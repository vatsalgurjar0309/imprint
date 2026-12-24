'use client'

import { useMemo, useState } from 'react'
import { Search, Users } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { EmptyState, PageHeader, Panel, PanelHeader } from '@/components/section'
import {
  formatCurrency,
  formatDate,
  formatPhone,
  initials,
  normalizePhone,
} from '@/lib/format'
import type { Order } from '@/lib/types'

interface CustomerSummary {
  name: string
  phone: string
  orders: Order[]
  completedCount: number
  totalSpent: number
  lastOrderAt: number
}

export function Customers() {
  const { orders, now } = useStore()
  const [search, setSearch] = useState('')
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null)

  const customers = useMemo(() => {
    const map = new Map<string, CustomerSummary>()
    const sorted = [...orders].sort((a, b) => b.createdAt - a.createdAt)

    for (const order of sorted) {
      const key = normalizePhone(order.customerPhone)
      const existing = map.get(key)
      if (existing) {
        existing.orders.push(order)
        if (order.status === 'completed') {
          existing.completedCount += 1
          if (order.payment === 'paid') existing.totalSpent += order.amount
        }
      } else {
        map.set(key, {
          name: order.customerName,
          phone: key,
          orders: [order],
          completedCount: order.status === 'completed' ? 1 : 0,
          totalSpent:
            order.status === 'completed' && order.payment === 'paid' ? order.amount : 0,
          lastOrderAt: order.createdAt,
        })
      }
    }

    return Array.from(map.values()).sort((a, b) => b.lastOrderAt - a.lastOrderAt)
  }, [orders])

  const query = search.trim().toLowerCase()
  const filtered = customers.filter(
    (customer) =>
      query.length === 0 ||
      customer.name.toLowerCase().includes(query) ||
      customer.phone.includes(query.replace(/\D/g, '') || query),
  )

  const selectedCustomer = selectedPhone
    ? (customers.find((customer) => customer.phone === selectedPhone) ?? null)
    : null

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Customers"
        description="People who have placed printing orders at your shop, with their order history."
      />

      <Panel>
        <PanelHeader
          title={`${customers.length} ${customers.length === 1 ? 'customer' : 'customers'}`}
          description="Only the name and mobile number shared while ordering are kept."
          actions={
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name or mobile number"
                aria-label="Search customers"
                className="h-9 bg-card pl-8"
              />
            </div>
          }
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" aria-hidden="true" />}
            title={customers.length === 0 ? 'No customers yet' : 'No customers match your search'}
            description={
              customers.length === 0
                ? 'Customers appear here automatically after placing their first order.'
                : 'Try a different name or mobile number.'
            }
            action={
              customers.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-3.5"
                  onClick={() => setSearch('')}
                >
                  Clear search
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium sm:pl-5">
                    Customer
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Orders
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">
                    Total Spent
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">
                    Last Order
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium sm:pr-5">
                    History
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((customer) => (
                  <tr key={customer.phone} className="hover:bg-muted/40">
                    <td className="px-4 py-3 sm:pl-5">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-info-soft text-xs font-semibold text-accent-foreground"
                          aria-hidden="true"
                        >
                          {initials(customer.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {customer.name}
                          </p>
                          <p className="tabular text-xs text-muted-foreground">
                            +91 {formatPhone(customer.phone)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="tabular px-3 py-3 text-right text-sm text-foreground">
                      {customer.orders.length}
                    </td>
                    <td className="tabular hidden px-3 py-3 text-right text-sm font-medium text-foreground sm:table-cell">
                      {formatCurrency(customer.totalSpent)}
                    </td>
                    <td className="hidden px-3 py-3 text-sm whitespace-nowrap text-muted-foreground md:table-cell">
                      {formatDate(customer.lastOrderAt)}
                    </td>
                    <td className="px-4 py-3 text-right sm:pr-5">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-8 px-3"
                        onClick={() => setSelectedPhone(customer.phone)}
                      >
                        View history
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        open={!!selectedCustomer}
        onOpenChange={(open) => {
          if (!open) setSelectedPhone(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {selectedCustomer ? (
            <>
              <DialogHeader>
                <DialogTitle>{selectedCustomer.name}</DialogTitle>
                <DialogDescription>
                  +91 {formatPhone(selectedCustomer.phone)} ·{' '}
                  {selectedCustomer.orders.length}{' '}
                  {selectedCustomer.orders.length === 1 ? 'order' : 'orders'} ·{' '}
                  {formatCurrency(selectedCustomer.totalSpent)} paid
                </DialogDescription>
              </DialogHeader>

              <ul className="divide-y divide-border rounded-lg border border-border">
                {selectedCustomer.orders.map((order) => (
                  <li key={order.id} className="flex items-start justify-between gap-3 p-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {order.id}
                        </span>
                        <StatusBadge status={order.status} />
                      </div>
                      <p className="mt-1.5 text-sm break-all text-foreground">
                        {order.document.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDate(order.createdAt)} · {order.preferences.copies}{' '}
                        {order.preferences.copies === 1 ? 'copy' : 'copies'} ·{' '}
                        {order.preferences.color === 'bw' ? 'B&W' : 'Colour'}
                      </p>
                    </div>
                    <span className="tabular shrink-0 text-sm font-medium text-foreground">
                      {formatCurrency(order.amount)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Record as of {formatDate(now)}. Customer document access is controlled by
                the retention setting in Settings.
              </p>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
