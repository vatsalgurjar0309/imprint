'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Home,
  Inbox,
  IndianRupee,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Printer,
  QrCode,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react'
import { Logo } from '@/components/logo'
import { useStore } from '@/components/store-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/dashboard/orders', label: 'New Orders', icon: Inbox, badge: 'new' as const },
  { href: '/dashboard/queue', label: 'Printing Queue', icon: ListOrdered },
  { href: '/dashboard/completed', label: 'Completed Orders', icon: CheckCircle2 },
  { href: '/dashboard/customers', label: 'Customers', icon: Users },
  { href: '/dashboard/pricing', label: 'Pricing Settings', icon: IndianRupee },
  { href: '/dashboard/qr', label: 'QR Code', icon: QrCode },
  { href: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
]

export function DashboardShell({
  children,
  ownerName,
  ownerEmail,
}: {
  children: ReactNode
  ownerName?: string
  ownerEmail?: string | null
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { shop, settings, orders, isRefreshing, refreshOrders } = useStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [refreshedNotice, setRefreshedNotice] = useState(false)

  async function handleRefresh() {
    const res = await refreshOrders()
    if (res) {
      setRefreshedNotice(true)
      window.setTimeout(() => setRefreshedNotice(false), 2000)
    }
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      const supabase = createSupabaseBrowserClient()
      await supabase.auth.signOut()
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      router.push('/login?reason=logged_out')
      router.refresh()
    }
  }

  const newOrdersCount = orders.filter((order) => order.status === 'new').length

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const currentItem =
    NAV_ITEMS.find((item) => isActive(item.href, item.exact)) ?? NAV_ITEMS[0]

  function renderSidebar(showClose: boolean) {
    return (
      <div className="flex h-full flex-col text-sidebar-foreground">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
          <Logo href="/dashboard" inverted />
          {showClose ? (
            <button
              type="button"
              aria-label="Close navigation"
              className="inline-flex size-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={() => setMobileOpen(false)}
            >
              <X className="size-4.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="border-b border-sidebar-border px-4 py-3.5">
          <div className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-white/6 p-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-brand-gold">
              <Printer className="size-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{shop.name}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-300">
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    settings.acceptingOrders ? 'bg-emerald-400' : 'bg-amber-400',
                  )}
                  aria-hidden="true"
                />
                {settings.acceptingOrders ? 'Open · Accepting orders' : 'Closed'}
              </p>
            </div>
          </div>
        </div>

        <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-3 py-3">
          <ul className="flex flex-col gap-0.5">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href, item.exact)
              const Icon = item.icon
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand-gold/50',
                      active
                        ? 'bg-sidebar-accent font-semibold text-white shadow-[inset_3px_0_0_var(--brand-gold)]'
                        : 'font-medium text-slate-300 hover:bg-white/8 hover:text-white',
                    )}
                  >
                    <Icon
                      className={cn('size-4 shrink-0', active ? 'text-brand-gold' : 'text-slate-300')}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                    {item.badge === 'new' && newOrdersCount > 0 ? (
                      <span className="tabular ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e14d43] px-1.5 text-[11px] font-semibold text-white">
                        {newOrdersCount}
                      </span>
                    ) : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="flex shrink-0 flex-col gap-0.5 border-t border-sidebar-border p-3">
          <Link
            href={`/shop/${shop.slug}`}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/8 hover:text-white"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            View shop page
          </Link>
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/8 hover:text-white"
          >
            <Home className="size-4" aria-hidden="true" />
            imprint website
          </Link>
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-300 transition-colors hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-50"
          >
            <LogOut className="size-4" aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {ownerName || ownerEmail ? (
            <div className="mt-1 border-t border-sidebar-border px-3 pt-2.5">
              {ownerName ? (
                <p className="truncate text-xs font-medium text-white">{ownerName}</p>
              ) : null}
              {ownerEmail ? (
                <p className="truncate text-[11px] text-slate-300">{ownerEmail}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-sidebar-border bg-sidebar lg:block">
        {renderSidebar(false)}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-foreground/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar shadow-xl">
            {renderSidebar(true)}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-border text-foreground lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4.5" aria-hidden="true" />
            </button>
            <Logo className="lg:hidden" href="/dashboard" />
            <p className="hidden truncate text-sm font-medium text-foreground lg:block">
              {currentItem.label}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={cn(
                'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex',
                settings.acceptingOrders
                  ? 'border-success/25 bg-success-soft text-success'
                  : 'border-warning/25 bg-warning-soft text-warning',
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  settings.acceptingOrders ? 'bg-success' : 'bg-warning',
                )}
                aria-hidden="true"
              />
              {settings.acceptingOrders ? 'Accepting orders' : 'Orders paused'}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRefreshing}
              onClick={handleRefresh}
              aria-label="Refresh orders"
              className="h-8 gap-1.5 px-2.5"
            >
              <RefreshCw
                className={cn('size-3.5', isRefreshing && 'animate-spin')}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {isRefreshing ? 'Refreshing…' : refreshedNotice ? 'Updated' : 'Refresh'}
              </span>
            </Button>
            <Link
              href={`/shop/${shop.slug}`}
              className={cn(buttonVariants({ variant: 'outline' }), 'h-8 px-3')}
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">View shop page</span>
              <span className="sm:hidden">Shop</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}
