'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderLock,
  Image as ImageIcon,
  Inbox,
  Loader2,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  User,
} from 'lucide-react'
import { Logo } from '@/components/logo'
import { OrderDetailsDialog } from '@/components/order-details-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState, ErrorText, Panel, PanelHeader } from '@/components/section'
import { isImageFile, isSupportedFile } from '@/lib/documents'
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatFileSize,
  formatPhone,
  isValidPhone,
  normalizePhone,
} from '@/lib/format'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import type { Order, VaultDocument } from '@/lib/types'
import { cn } from '@/lib/utils'

type TabKey = 'orders' | 'vault' | 'settings'

export interface AccountOrder extends Order {
  shopName?: string
  shopSlug?: string
}

export interface AccountCustomer {
  id: string
  name: string
  phone: string
  phoneVerified: boolean
}

const SMS_OTP_ENABLED = process.env.NEXT_PUBLIC_SMS_OTP_ENABLED === 'true'

export function AccountView({
  initialTab,
  initialCustomer,
  initialOrders,
  initialVault,
  shopSlug,
}: {
  initialTab: TabKey
  initialCustomer: AccountCustomer | null
  initialOrders: AccountOrder[]
  initialVault: VaultDocument[]
  shopSlug?: string
}) {
  const [customer, setCustomer] = useState<AccountCustomer | null>(initialCustomer)
  const [orders, setOrders] = useState<AccountOrder[]>(initialOrders)
  const [vault, setVault] = useState<VaultDocument[]>(initialVault)

  const [tab, setTab] = useState<TabKey>(initialTab)
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'completed'>('all')
  const [selectedOrder, setSelectedOrder] = useState<AccountOrder | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // Sign-in form state when unauthenticated
  const [loginName, setLoginName] = useState('')
  const [loginPhone, setLoginPhone] = useState('')
  const [loginAttempted, setLoginAttempted] = useState(false)
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpVerified, setOtpVerified] = useState(false)
  const [otpMsg, setOtpMsg] = useState('')

  // Vault actions
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [vaultError, setVaultError] = useState('')
  const [vaultBusy, setVaultBusy] = useState(false)
  const [renameTarget, setRenameTarget] = useState<VaultDocument | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<VaultDocument | null>(null)

  // Settings form
  const [name, setName] = useState(initialCustomer?.name ?? '')
  const [settingsAttempted, setSettingsAttempted] = useState(false)
  const [settingsBusy, setSettingsBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const targetShopSlug =
    shopSlug || orders.find((o) => o.shopSlug)?.shopSlug || null

  const filteredMyOrders = orders.filter((order) => {
    if (orderFilter === 'active') {
      return ['new', 'accepted', 'printing', 'ready'].includes(order.status)
    }
    if (orderFilter === 'completed') {
      return order.status === 'completed' || order.status === 'rejected'
    }
    return true
  })

  async function loadAccountData() {
    setRefreshing(true)
    try {
      const url = shopSlug
        ? `/api/customer/account?shop=${encodeURIComponent(shopSlug)}`
        : '/api/customer/account'
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) return
      const json = await res.json()
      setCustomer(json.customer)
      setOrders(json.orders ?? [])
      setVault(json.vault ?? [])
      setName(json.customer?.name ?? '')
    } finally {
      setRefreshing(false)
    }
  }

  async function handleSendOtp() {
    setLoginError('')
    setOtpMsg('')
    const digits = normalizePhone(loginPhone)
    if (digits.length !== 10) {
      setLoginError('Enter a valid 10-digit mobile number.')
      return
    }
    setLoginBusy(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error } = await supabase.auth.signInWithOtp({ phone: `+91${digits}` })
      if (error) setLoginError(error.message)
      else {
        setOtpSent(true)
        setOtpMsg(`OTP sent to +91 ${digits}`)
      }
    } catch {
      setLoginError('Unable to send OTP right now.')
    } finally {
      setLoginBusy(false)
    }
  }

  async function handleVerifyOtp() {
    setLoginError('')
    setOtpMsg('')
    const digits = normalizePhone(loginPhone)
    if (digits.length !== 10 || otpCode.trim().length < 4) {
      setLoginError('Enter the SMS OTP.')
      return
    }
    setLoginBusy(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error } = await supabase.auth.verifyOtp({
        phone: `+91${digits}`,
        token: otpCode.trim(),
        type: 'sms',
      })
      if (error) setLoginError(error.message)
      else {
        setOtpVerified(true)
        setOtpMsg('Mobile number verified.')
      }
    } catch {
      setLoginError('OTP verification failed.')
    } finally {
      setLoginBusy(false)
    }
  }

  async function handleSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoginAttempted(true)
    setLoginError('')

    const cleanName = loginName.trim()
    const cleanPhone = normalizePhone(loginPhone)
    if (cleanName.length < 2 || !isValidPhone(cleanPhone)) return
    if (SMS_OTP_ENABLED && !otpVerified) {
      setLoginError('Please verify your mobile number via SMS OTP first.')
      return
    }

    setLoginBusy(true)
    try {
      const res = await fetch('/api/customer/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, phone: cleanPhone }),
      })
      const json = await res.json()
      if (!res.ok) {
        setLoginError(json.error || 'Could not sign in.')
        return
      }
      await loadAccountData()
    } catch {
      setLoginError('Network error while signing in.')
    } finally {
      setLoginBusy(false)
    }
  }

  async function handleLogout() {
    await fetch('/api/customer/logout', { method: 'POST' })
    setCustomer(null)
    setOrders([])
    setVault([])
    setLoginName('')
    setLoginPhone('')
    setOtpSent(false)
    setOtpCode('')
    setOtpVerified(false)
    setLoginAttempted(false)
  }

  async function handleVaultUpload(file: File | undefined) {
    if (!file) return
    if (!isSupportedFile(file.name)) {
      setVaultError('Unsupported file type. Please upload a PDF, DOC, DOCX, JPG or PNG.')
      return
    }
    if (file.size > 50 * 1024 * 1024) {
      setVaultError('This file is larger than 50 MB.')
      return
    }
    setVaultError('')
    setVaultBusy(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/customer/vault', { method: 'POST', body: form })
      const json = await res.json()
      if (!res.ok) {
        setVaultError(json.error || 'Upload failed.')
        return
      }
      setVault((current) => [json.document as VaultDocument, ...current])
    } catch {
      setVaultError('Network error while uploading document.')
    } finally {
      setVaultBusy(false)
    }
  }

  function openRename(doc: VaultDocument) {
    setRenameTarget(doc)
    setRenameValue(doc.name)
  }

  async function submitRename() {
    if (!renameTarget) return
    const nextName = renameValue.trim()
    if (nextName.length < 1) return
    const res = await fetch(`/api/customer/vault/${encodeURIComponent(renameTarget.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nextName }),
    })
    if (res.ok) {
      setVault((current) =>
        current.map((d) => (d.id === renameTarget.id ? { ...d, name: nextName } : d)),
      )
    }
    setRenameTarget(null)
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    const res = await fetch(`/api/customer/vault/${encodeURIComponent(deleteTarget.id)}`, {
      method: 'DELETE',
    })
    if (res.ok) {
      setVault((current) => current.filter((d) => d.id !== deleteTarget.id))
    }
    setDeleteTarget(null)
  }

  async function handleSaveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customer) return
    setSettingsAttempted(true)
    setSaved(false)
    if (name.trim().length < 2) return
    setSettingsBusy(true)
    try {
      const res = await fetch('/api/customer/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), phone: customer.phone }),
      })
      if (res.ok) {
        const json = await res.json()
        setCustomer(json.customer)
        setSaved(true)
      }
    } finally {
      setSettingsBusy(false)
    }
  }

  const nameError = settingsAttempted && name.trim().length < 2

  if (!customer) {
    const lNameErr = loginAttempted && loginName.trim().length < 2
    const lPhoneErr = loginAttempted && !isValidPhone(loginPhone)

    return (
      <div className="flex min-h-screen flex-col bg-background">
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
            <Logo />
            <Link
              href="/track"
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Track an order
            </Link>
          </div>
        </header>

        <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-14">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(20,28,43,0.04)] sm:p-7">
            <div className="flex size-10 items-center justify-center rounded-lg bg-info-soft text-primary">
              <User className="size-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
              Sign in to My Account
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Enter your name and mobile number to view your printing orders and Document
              Vault.
            </p>

            <form onSubmit={handleSignIn} className="mt-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="acct-login-name" className="text-sm font-medium text-foreground">
                  Your name
                </label>
                <Input
                  id="acct-login-name"
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  placeholder="e.g. Rohan Sharma"
                  autoComplete="name"
                  aria-invalid={lNameErr}
                  className="h-10 bg-card"
                />
                {lNameErr ? <ErrorText>Please enter your name.</ErrorText> : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="acct-login-phone" className="text-sm font-medium text-foreground">
                  Mobile number
                </label>
                <div className="flex gap-2">
                  <Input
                    id="acct-login-phone"
                    type="tel"
                    inputMode="numeric"
                    disabled={otpVerified}
                    value={loginPhone}
                    onChange={(e) => {
                      setLoginPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      setOtpSent(false)
                      setOtpVerified(false)
                    }}
                    placeholder="10-digit mobile number"
                    aria-invalid={lPhoneErr}
                    className="h-10 bg-card"
                  />
                  {SMS_OTP_ENABLED && !otpVerified ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loginBusy || normalizePhone(loginPhone).length !== 10}
                      onClick={handleSendOtp}
                      className="h-10 shrink-0 px-3"
                    >
                      {otpSent ? 'Resend' : 'Send OTP'}
                    </Button>
                  ) : null}
                </div>
                {lPhoneErr ? <ErrorText>Enter a valid 10-digit mobile number.</ErrorText> : null}
              </div>

              {SMS_OTP_ENABLED && otpSent && !otpVerified ? (
                <div className="flex gap-2">
                  <Input
                    value={otpCode}
                    inputMode="numeric"
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit OTP"
                    className="h-9 bg-card font-mono"
                  />
                  <Button type="button" size="sm" onClick={handleVerifyOtp} className="h-9 px-3">
                    Verify
                  </Button>
                </div>
              ) : null}

              {otpMsg ? <p className="text-xs text-primary">{otpMsg}</p> : null}
              {loginError ? <ErrorText>{loginError}</ErrorText> : null}

              <Button type="submit" className="mt-1 h-10 w-full gap-2" disabled={loginBusy}>
                {loginBusy ? 'Signing in…' : 'Open My Account'}
                {!loginBusy ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
              </Button>
            </form>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex">
        <div className="flex h-14 items-center border-b border-sidebar-border px-4">
          <Logo inverted />
        </div>
        <nav aria-label="Customer account" className="flex-1 px-3 py-4">
          <ul className="flex flex-col gap-1">
            {(
              [
                { key: 'orders', label: 'My Orders', icon: FileText },
                { key: 'vault', label: 'Document Vault', icon: FolderLock },
                { key: 'settings', label: 'Settings', icon: Settings },
              ] as const
            ).map((item) => {
              const active = tab === item.key
              const Icon = item.icon
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                      active
                        ? 'bg-sidebar-accent font-semibold text-white shadow-[inset_3px_0_0_var(--brand-gold)]'
                        : 'font-medium text-slate-300 hover:bg-white/8 hover:text-white',
                    )}
                  >
                    <Icon
                      className={cn('size-4', active ? 'text-brand-gold' : 'text-slate-300')}
                      aria-hidden="true"
                    />
                    {item.label}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="flex flex-col gap-0.5 border-t border-sidebar-border p-3">
          <Link
            href="/track"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/8 hover:text-white"
          >
            <Search className="size-4" aria-hidden="true" />
            Track an order
          </Link>
          {targetShopSlug ? (
            <Link
              href={`/shop/${targetShopSlug}`}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/8 hover:text-white"
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              Back to shop
            </Link>
          ) : null}
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-200"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Logout
          </button>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
            <div className="lg:hidden">
              <Logo />
            </div>
            <p className="hidden text-sm font-medium text-foreground lg:block">
              Customer Portal
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={refreshing}
                onClick={loadAccountData}
                className="h-8 gap-1.5 px-2.5"
              >
                <RefreshCw
                  className={cn('size-3.5', refreshing && 'animate-spin')}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
              {targetShopSlug ? (
                <Link
                  href={`/shop/${targetShopSlug}`}
                  className={cn(buttonVariants({ variant: 'outline' }), 'h-8 px-3')}
                >
                  Place an order
                </Link>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="h-8 px-2.5 text-muted-foreground hover:text-destructive lg:hidden"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {tab === 'orders'
                ? 'My Orders'
                : tab === 'vault'
                  ? 'Document Vault'
                  : 'Account Settings'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Signed in as {customer.name} · +91 {formatPhone(customer.phone)}
              {shopSlug ? ` · Filtered to shop /${shopSlug}` : ''}
            </p>
          </div>

          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value as TabKey)}
            className="mt-6 gap-5"
          >
            <TabsList className="h-10 w-full sm:w-fit lg:hidden">
              <TabsTrigger value="orders" className="flex-1 px-3.5 sm:flex-none">
                My Orders
              </TabsTrigger>
              <TabsTrigger value="vault" className="flex-1 px-3.5 sm:flex-none">
                Document Vault
              </TabsTrigger>
              <TabsTrigger value="settings" className="flex-1 px-3.5 sm:flex-none">
                Settings
              </TabsTrigger>
            </TabsList>

            {/* My Orders */}
            <TabsContent value="orders">
              <Panel>
                <PanelHeader
                  title="My Orders"
                  description={`${orders.length} ${
                    orders.length === 1 ? 'order' : 'orders'
                  } placed with your mobile number.`}
                  actions={
                    <div
                      className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5"
                      role="group"
                      aria-label="Filter orders"
                    >
                      {(
                        [
                          { value: 'all', label: 'All Orders' },
                          { value: 'active', label: 'Active' },
                          { value: 'completed', label: 'Completed' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setOrderFilter(opt.value)}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                            orderFilter === opt.value
                              ? 'bg-card text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  }
                />
                {filteredMyOrders.length === 0 ? (
                  <EmptyState
                    icon={<Inbox className="size-5" aria-hidden="true" />}
                    title="No orders found"
                    description="Scan a print shop's QR code and submit a document to see your orders here."
                    action={
                      targetShopSlug ? (
                        <Link
                          href={`/shop/${targetShopSlug}`}
                          className={cn(buttonVariants(), 'h-10 px-4')}
                        >
                          Place an order
                        </Link>
                      ) : undefined
                    }
                  />
                ) : (
                  <ul className="divide-y divide-border">
                    {filteredMyOrders.map((order) => (
                      <li
                        key={order.id}
                        className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <FileText className="size-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-medium text-muted-foreground">
                                {order.id}
                              </span>
                              <span className="text-sm font-medium break-all text-foreground">
                                {order.document.name}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {order.shopName ?? 'Print Shop'} ·{' '}
                              {formatDateTime(order.createdAt)}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 sm:hidden">
                              <span className="tabular text-sm font-semibold text-foreground">
                                {formatCurrency(order.amount)}
                              </span>
                              <StatusBadge status={order.status} />
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
                          <span className="tabular hidden text-sm font-semibold text-foreground sm:inline">
                            {formatCurrency(order.amount)}
                          </span>
                          <span className="hidden sm:inline-flex">
                            <StatusBadge status={order.status} />
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-8 px-3"
                            onClick={() => setSelectedOrder(order)}
                          >
                            Details
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </TabsContent>

            {/* Document Vault */}
            <TabsContent value="vault">
              <Panel>
                <PanelHeader
                  title="My Document Vault"
                  description="Optional documents you saved for future printing. Stored separately from any shop's temporary storage."
                  actions={
                    <>
                      <input
                        ref={fileInputRef}
                        id="vault-upload"
                        type="file"
                        className="sr-only"
                        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                        onChange={(event) => {
                          void handleVaultUpload(event.target.files?.[0])
                          event.target.value = ''
                        }}
                      />
                      <Button
                        type="button"
                        disabled={vaultBusy}
                        className="h-9 gap-1.5 px-3.5"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {vaultBusy ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Upload className="size-4" aria-hidden="true" />
                        )}
                        {vaultBusy ? 'Uploading…' : 'Upload document'}
                      </Button>
                    </>
                  }
                />

                {vaultError ? (
                  <div className="border-b border-border px-4 py-2.5 sm:px-5">
                    <ErrorText>{vaultError}</ErrorText>
                  </div>
                ) : null}

                {vault.length === 0 ? (
                  <EmptyState
                    icon={<FolderLock className="size-5" aria-hidden="true" />}
                    title="Your vault is empty"
                    description="Upload a document here or choose 'Save to vault' after placing an order to reuse it later."
                    action={
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 gap-1.5 px-3.5"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="size-4" aria-hidden="true" />
                        Upload document
                      </Button>
                    }
                  />
                ) : (
                  <ul className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
                    {vault.map((doc) => {
                      const Icon = isImageFile(doc.name) ? ImageIcon : FileText
                      return (
                        <li
                          key={doc.id}
                          className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4"
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                              <Icon className="size-4.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium break-all text-foreground">
                                {doc.name}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {doc.pages} {doc.pages === 1 ? 'page' : 'pages'} ·{' '}
                                {formatFileSize(doc.sizeKb)}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Saved {formatDate(doc.addedAt)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {targetShopSlug ? (
                              <Link
                                href={`/shop/${targetShopSlug}?doc=${doc.id}`}
                                className={cn(
                                  buttonVariants({ variant: 'outline' }),
                                  'h-8 flex-1 px-3',
                                )}
                              >
                                Use for new order
                              </Link>
                            ) : (
                              <span className="flex-1 text-xs text-muted-foreground">
                                Scan a shop QR to print
                              </span>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Rename ${doc.name}`}
                              onClick={() => openRename(doc)}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${doc.name}`}
                              onClick={() => setDeleteTarget(doc)}
                              className="text-muted-foreground hover:bg-danger-soft hover:text-destructive"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}

                <div className="flex items-start gap-2 rounded-b-xl border-t border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground sm:px-5">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <p>
                    Placing an order never adds a document to your vault automatically.
                    Deleting a shop&apos;s temporary copy never removes files from your
                    Document Vault.
                  </p>
                </div>
              </Panel>
            </TabsContent>

            {/* Account settings */}
            <TabsContent value="settings">
              <Panel>
                <PanelHeader
                  title="Account Settings"
                  description="Your name and mobile number identify your orders across visits."
                />
                <form onSubmit={handleSaveSettings} noValidate className="p-4 sm:p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="account-name"
                        className="text-sm font-medium text-foreground"
                      >
                        Name
                      </label>
                      <Input
                        id="account-name"
                        value={name}
                        onChange={(event) => {
                          setName(event.target.value)
                          setSaved(false)
                        }}
                        autoComplete="name"
                        aria-invalid={nameError}
                        className="h-10 bg-card"
                      />
                      {nameError ? <ErrorText>Please enter your name.</ErrorText> : null}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="account-phone"
                        className="text-sm font-medium text-foreground"
                      >
                        Mobile number
                      </label>
                      <Input
                        id="account-phone"
                        type="tel"
                        disabled
                        value={`+91 ${formatPhone(customer.phone)}`}
                        className="h-10 bg-muted"
                      />
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        To switch mobile numbers, click Logout in the sidebar.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Button type="submit" className="h-10 px-4" disabled={settingsBusy}>
                      {settingsBusy ? 'Saving…' : 'Save changes'}
                    </Button>
                    {saved ? (
                      <p
                        role="status"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-success"
                      >
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        Details updated.
                      </p>
                    ) : null}
                  </div>
                </form>
              </Panel>
            </TabsContent>
          </Tabs>

          <p className="mt-8 text-center text-xs text-muted-foreground">
            <Link href="/" className="transition-colors hover:text-foreground">
              Powered by imprint
            </Link>
          </p>
        </main>
      </div>

      <OrderDetailsDialog
        order={selectedOrder}
        open={!!selectedOrder}
        previewEndpoint="/api/customer/documents/preview"
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null)
        }}
      />

      {/* Rename vault document */}
      <Dialog
        open={!!renameTarget}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename document</DialogTitle>
            <DialogDescription>
              Give this document a name that is easy to recognise later.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            aria-label="Document name"
            autoFocus
            className="h-10"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 px-3.5"
              onClick={() => setRenameTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-9 px-3.5"
              disabled={renameValue.trim().length < 1}
              onClick={submitRename}
            >
              Save name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete vault document */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete document</DialogTitle>
            <DialogDescription>
              &ldquo;{deleteTarget?.name}&rdquo; will be permanently removed from your
              Document Vault.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 px-3.5"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-9 px-3.5"
              onClick={confirmDelete}
            >
              Delete document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
