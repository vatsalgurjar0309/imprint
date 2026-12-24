'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FileText, Search } from 'lucide-react'
import { Logo } from '@/components/logo'
import { OrderTimeline } from '@/components/order-timeline'
import { StatusBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ErrorText, Panel } from '@/components/section'
import {
  formatCurrency,
  formatDateTime,
  formatPhone,
  normalizePhone,
} from '@/lib/format'
import { describePreferences } from '@/lib/pricing'

export function TrackOrder({ initialOrderId }: { initialOrderId?: string }) {
  const { orders, shop } = useStore()
  const [orderId, setOrderId] = useState(initialOrderId ?? '')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [resultId, setResultId] = useState<string | null>(null)

  const result = resultId
    ? (orders.find((order) => order.id === resultId) ?? null)
    : null

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedId = orderId.trim().toUpperCase()
    const normalizedPhone = normalizePhone(phone)

    if (!normalizedId || normalizedPhone.length !== 10) {
      setResultId(null)
      setError('Enter your order ID and your 10-digit mobile number.')
      return
    }

    const match = orders.find(
      (order) =>
        order.id.toUpperCase() === normalizedId &&
        normalizePhone(order.customerPhone) === normalizedPhone,
    )

    if (!match) {
      setResultId(null)
      setError(
        'We couldn’t find an order with those details. Check the order ID and mobile number and try again.',
      )
      return
    }

    setError('')
    setResultId(match.id)
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Link
            href="/shop/sharma-digital-press"
            className="text-sm font-medium text-primary underline-offset-2 hover:underline"
          >
            Place a new order
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Track Your Order
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Enter the order ID from your confirmation and the mobile number you used to
            order.
          </p>
        </div>

        <Panel className="p-5">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="track-order-id"
                  className="text-sm font-medium text-foreground"
                >
                  Order ID
                </label>
                <Input
                  id="track-order-id"
                  value={orderId}
                  onChange={(event) => setOrderId(event.target.value.toUpperCase())}
                  placeholder="e.g. PF-1042"
                  autoCapitalize="characters"
                  autoComplete="off"
                  aria-invalid={!!error}
                  className="h-10 bg-card font-mono"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="track-phone"
                  className="text-sm font-medium text-foreground"
                >
                  Mobile number
                </label>
                <Input
                  id="track-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) =>
                    setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  placeholder="10-digit mobile number"
                  aria-invalid={!!error}
                  className="h-10 bg-card"
                />
              </div>
            </div>

            {error ? <ErrorText>{error}</ErrorText> : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button type="submit" className="h-10 gap-2 px-4">
                <Search className="size-4" aria-hidden="true" />
                Track Order
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Testing the prototype?{' '}
                <button
                  type="button"
                  className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
                  onClick={() => {
                    setOrderId('PF-1042')
                    setPhone('9876543210')
                    setError('')
                    setResultId('PF-1042')
                  }}
                >
                  Try demo order PF-1042
                </button>
              </p>
            </div>
          </form>
        </Panel>

        {result ? (
          <Panel className="mt-5">
            <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-base font-semibold text-foreground">
                  {result.id}
                </span>
                <StatusBadge status={result.status} />
              </div>
              <p className="text-xs text-muted-foreground">
                Placed {formatDateTime(result.createdAt)}
              </p>
            </div>

            <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
              <div className="flex items-start gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Document</p>
                  <p className="mt-0.5 flex items-start gap-1.5 text-sm font-medium break-all text-foreground">
                    <FileText
                      className="mt-0.5 size-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    {result.document.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {describePreferences(result.preferences)} · {result.preferences.copies}{' '}
                    {result.preferences.copies === 1 ? 'copy' : 'copies'} ·{' '}
                    {result.preferences.selectedPages} pages
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Shop</p>
                  <p className="mt-0.5 text-sm font-medium text-foreground">{shop.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{shop.address}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Estimated price</p>
                  <p className="tabular mt-0.5 text-sm font-semibold text-foreground">
                    {formatCurrency(result.amount)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Pay at the counter</p>
                </div>
              </div>
            </div>

            <div className="border-t border-border px-5 py-4">
              <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Order status
              </p>
              <OrderTimeline order={result} />
            </div>

            <div className="flex flex-col gap-2 rounded-b-xl border-t border-border bg-muted/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Order placed for {result.customerName} · {formatPhone(result.customerPhone)}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setResultId(null)
                  setOrderId('')
                  setPhone('')
                  setError('')
                }}
              >
                Track another order
              </Button>
            </div>
          </Panel>
        ) : null}

        <p className="mt-8 text-center text-xs text-muted-foreground">
          <Link href="/" className="transition-colors hover:text-foreground">
            Powered by imprint
          </Link>
        </p>
      </main>
    </div>
  )
}
