'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FileText, Loader2, Search } from 'lucide-react'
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
import type { Order, Shop } from '@/lib/types'

export function TrackOrder({ initialOrderId }: { initialOrderId?: string }) {
  const { orders, shop } = useStore()
  const [orderId, setOrderId] = useState(initialOrderId ?? '')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Order | null>(null)
  const [resultShop, setResultShop] = useState<Shop | null>(null)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedId = orderId.trim().toUpperCase()
    const normalizedPhone = normalizePhone(phone)

    if (!normalizedId || normalizedPhone.length !== 10) {
      setResult(null)
      setError('Enter your order ID and your 10-digit mobile number.')
      return
    }

    setLoading(true)
    setError('')
    try {
      const res = await fetch(
        `/api/track?order=${encodeURIComponent(normalizedId)}&phone=${encodeURIComponent(normalizedPhone)}`,
        { cache: 'no-store' },
      )
      if (res.ok) {
        const json = await res.json()
        setResult(json.order as Order)
        setResultShop((json.shop as Shop | null) ?? shop)
        return
      }

      if (res.status === 404) {
        setResult(null)
        setError(
          'We couldn’t find an order with those details. Check the order ID and mobile number and try again.',
        )
        return
      }

      // Fallback to in-memory prototype list only if API is unconfigured
      const localMatch = orders.find(
        (o) =>
          o.id.toUpperCase() === normalizedId &&
          normalizePhone(o.customerPhone) === normalizedPhone,
      )
      if (localMatch) {
        setResult(localMatch)
        setResultShop(shop)
        return
      }

      setResult(null)
      setError('Unable to check order status right now.')
    } catch {
      setResult(null)
      setError('Network error while checking order status.')
    } finally {
      setLoading(false)
    }
  }

  const displayShop = resultShop ?? shop

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Link
            href="/login"
            className="text-sm font-medium text-primary underline-offset-2 hover:underline"
          >
            Shop Login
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
                  placeholder="e.g. PF-1049"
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
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) =>
                    setPhone(event.target.value.replace(/[^\d+\s-]/g, '').slice(0, 16))
                  }
                  placeholder="10-digit number or +91 9876543210"
                  aria-invalid={!!error}
                  className="h-10 bg-card"
                />
              </div>
            </div>

            {error ? <ErrorText>{error}</ErrorText> : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button type="submit" className="h-10 gap-2 px-4" disabled={loading}>
                {loading ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="size-4" aria-hidden="true" />
                )}
                {loading ? 'Checking…' : 'Track Order'}
              </Button>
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
                  <p className="mt-0.5 text-sm font-medium text-foreground">{displayShop.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{displayShop.address}</p>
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
                  setResult(null)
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
