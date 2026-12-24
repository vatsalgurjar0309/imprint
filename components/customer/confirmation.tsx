'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, CheckCircle2, Copy, FolderLock, Search } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import { formatCurrency } from '@/lib/format'
import type { Order } from '@/lib/types'
import { cn } from '@/lib/utils'

export function OrderConfirmation({
  order,
  onNewOrder,
}: {
  order: Order
  onNewOrder: () => void
}) {
  const { shop, addVaultDocument } = useStore()
  const [copied, setCopied] = useState(false)
  const [saveChecked, setSaveChecked] = useState(false)
  const [saved, setSaved] = useState(false)

  async function copyOrderId() {
    try {
      await navigator.clipboard.writeText(order.id)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function saveToVault() {
    addVaultDocument({
      name: order.document.name,
      sizeKb: order.document.sizeKb,
      pages: order.document.pages,
    })
    setSaved(true)
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-border bg-card px-5 py-8 text-center shadow-[0_1px_2px_rgba(31,35,40,0.04)] sm:px-8">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Order submitted successfully
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          Your order has been sent to {shop.name}. The shop will review your document
          and accept it shortly.
        </p>
      </section>

      <section className="rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(31,35,40,0.04)]">
        <h3 className="border-b border-border px-5 py-3.5 text-sm font-semibold text-foreground">
          Order details
        </h3>
        <dl className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Order ID</dt>
            <dd className="mt-1 flex items-center gap-2">
              <span className="font-mono text-lg font-semibold text-foreground">
                {order.id}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Copy order ID"
                onClick={copyOrderId}
                className="text-muted-foreground"
              >
                {copied ? (
                  <Check className="size-3.5 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
              </Button>
            </dd>
            <p className="mt-1 text-xs text-muted-foreground">
              {copied ? 'Copied to clipboard' : 'Show this ID at the counter when you collect.'}
            </p>
          </div>

          <div>
            <dt className="text-xs font-medium text-muted-foreground">Current status</dt>
            <dd className="mt-1.5">
              <StatusBadge status={order.status} />
            </dd>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Waiting for the shop to accept your order.
            </p>
          </div>

          <div>
            <dt className="text-xs font-medium text-muted-foreground">Shop</dt>
            <dd className="mt-1 text-sm font-medium text-foreground">{shop.name}</dd>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {shop.address}
            </p>
          </div>

          <div>
            <dt className="text-xs font-medium text-muted-foreground">Estimated price</dt>
            <dd className="tabular mt-1 text-lg font-semibold text-foreground">
              {formatCurrency(order.amount)}
            </dd>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pay at the counter. The final amount is confirmed by the shop.
            </p>
          </div>
        </dl>
      </section>

      {/* Saving to the vault is always an explicit customer choice */}
      <section className="rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(31,35,40,0.04)] sm:p-5">
        <div className="flex items-start gap-3">
          <input
            id="save-to-vault"
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-primary"
            checked={saved || saveChecked}
            disabled={saved}
            onChange={(event) => setSaveChecked(event.target.checked)}
          />
          <label htmlFor="save-to-vault" className="min-w-0 cursor-pointer">
            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <FolderLock className="size-4 text-primary" aria-hidden="true" />
              Save this document to my Document Vault
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
              Optional. Keep a copy for future printing. Documents are never saved
              automatically, and your vault is stored separately from the shop&apos;s
              records.
            </span>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 sm:pl-7">
          {saved ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Saved to your Document Vault
            </p>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-9 px-3.5"
              disabled={!saveChecked}
              onClick={saveToVault}
            >
              Save to vault
            </Button>
          )}
          <Link
            href="/account?tab=vault"
            className="text-sm font-medium text-primary underline underline-offset-2 hover:text-primary/80"
          >
            Open Document Vault
          </Link>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-muted/40 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Search className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-foreground">Need to check on this order?</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Track it any time using your order ID{' '}
              <span className="font-mono text-foreground">{order.id}</span> and your mobile
              number. No account is needed.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Link
            href={`/track?order=${order.id}`}
            className={cn(buttonVariants(), 'h-10 gap-2 px-4')}
          >
            <Search className="size-4" aria-hidden="true" />
            Track this order
          </Link>
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={onNewOrder}
          >
            Place another order
          </Button>
          <Link
            href="/account"
            className={cn(buttonVariants({ variant: 'ghost' }), 'h-10 px-4')}
          >
            Go to My Orders
          </Link>
        </div>
      </section>
    </div>
  )
}
