'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  ExternalLink,
  FileText,
  FolderLock,
  Image as ImageIcon,
  Inbox,
  Pencil,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { Logo } from '@/components/logo'
import { OrderDetailsDialog } from '@/components/order-details-dialog'
import { StatusBadge } from '@/components/status-badge'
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
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState, ErrorText, Panel, PanelHeader } from '@/components/section'
import { isImageFile, isSupportedFile, mockDocumentFromFile } from '@/lib/documents'
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatFileSize,
  formatPhone,
  isValidPhone,
  normalizePhone,
} from '@/lib/format'
import type { Order, VaultDocument } from '@/lib/types'
import { cn } from '@/lib/utils'

type TabKey = 'orders' | 'vault' | 'settings'

export function AccountView({ initialTab }: { initialTab: TabKey }) {
  const {
    shop,
    orders,
    customer,
    vault,
    addVaultDocument,
    renameVaultDocument,
    deleteVaultDocument,
    updateCustomer,
  } = useStore()

  const [tab, setTab] = useState<TabKey>(initialTab)
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'completed'>('all')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  // Vault actions
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [vaultError, setVaultError] = useState('')
  const [renameTarget, setRenameTarget] = useState<VaultDocument | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<VaultDocument | null>(null)

  // Settings form
  const [name, setName] = useState(customer.name)
  const [phone, setPhone] = useState(customer.phone)
  const [settingsAttempted, setSettingsAttempted] = useState(false)
  const [saved, setSaved] = useState(false)

  const myOrders = orders
    .filter(
      (order) => normalizePhone(order.customerPhone) === normalizePhone(customer.phone),
    )
    .sort((a, b) => b.createdAt - a.createdAt)

  const filteredMyOrders = myOrders.filter((order) => {
    if (orderFilter === 'active') {
      return ['new', 'accepted', 'printing', 'ready'].includes(order.status)
    }
    if (orderFilter === 'completed') {
      return order.status === 'completed' || order.status === 'rejected'
    }
    return true
  })

  function handleVaultUpload(file: File | undefined) {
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
    const doc = mockDocumentFromFile(file)
    addVaultDocument(doc)
  }

  function openRename(doc: VaultDocument) {
    setRenameTarget(doc)
    setRenameValue(doc.name)
  }

  function submitRename() {
    if (!renameTarget) return
    const nextName = renameValue.trim()
    if (nextName.length < 1) return
    renameVaultDocument(renameTarget.id, nextName)
    setRenameTarget(null)
  }

  function confirmDelete() {
    if (!deleteTarget) return
    deleteVaultDocument(deleteTarget.id)
    setDeleteTarget(null)
  }

  function handleSaveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSettingsAttempted(true)
    setSaved(false)
    if (name.trim().length < 2 || !isValidPhone(phone)) return
    updateCustomer({ name: name.trim(), phone: normalizePhone(phone) })
    setPhone(normalizePhone(phone))
    setSaved(true)
  }

  const nameError = settingsAttempted && name.trim().length < 2
  const phoneError = settingsAttempted && !isValidPhone(phone)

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
          <Link
            href={`/shop/${shop.slug}`}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/8 hover:text-white"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Place an order
          </Link>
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
              <Link
                href="/track"
                className="hidden rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
              >
                Track an order
              </Link>
              <Link
                href={`/shop/${shop.slug}`}
                className={cn(buttonVariants({ variant: 'outline' }), 'h-9 px-3.5')}
              >
                Place an order
              </Link>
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
              Orders, saved documents and contact details for {customer.name} ·{' '}
              {formatPhone(customer.phone)}.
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
                Account Settings
              </TabsTrigger>
            </TabsList>

            {/* My Orders */}
            <TabsContent value="orders">
              <Panel>
                <PanelHeader
                  title="My Orders"
                  description={`${myOrders.length} ${
                    myOrders.length === 1 ? 'order' : 'orders'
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
                    description="When you place a printing order with this mobile number, it will appear here."
                    action={
                      <Link
                        href={`/shop/${shop.slug}`}
                        className={cn(buttonVariants(), 'h-10 px-4')}
                      >
                        Place your first order
                      </Link>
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
                            {shop.name} · {formatDateTime(order.createdAt)}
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
                description="Optional documents you saved for future printing. Your vault is stored separately from any shop's records."
                actions={
                  <>
                    <input
                      ref={fileInputRef}
                      id="vault-upload"
                      type="file"
                      className="sr-only"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                      onChange={(event) => {
                        handleVaultUpload(event.target.files?.[0])
                        event.target.value = ''
                      }}
                    />
                    <Button
                      type="button"
                      className="h-9 gap-1.5 px-3.5"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="size-4" aria-hidden="true" />
                      Upload document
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
                  description="Upload a document here to reuse it for future orders without uploading it again."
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
                          <Link
                            href={`/shop/${shop.slug}?doc=${doc.id}`}
                            className={cn(
                              buttonVariants({ variant: 'outline' }),
                              'h-8 flex-1 px-3',
                            )}
                          >
                            Use for new order
                          </Link>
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
                  Documents only appear here when you upload them yourself or choose
                  &ldquo;Save to vault&rdquo; after an order.
                </p>
              </div>
            </Panel>
          </TabsContent>

          {/* Account settings */}
          <TabsContent value="settings">
            <Panel>
              <PanelHeader
                title="Account Settings"
                description="Your name and mobile number are used to identify your orders. No password is needed."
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
                      inputMode="numeric"
                      autoComplete="tel"
                      value={phone}
                      onChange={(event) => {
                        setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))
                        setSaved(false)
                      }}
                      aria-invalid={phoneError}
                      className="h-10 bg-card"
                    />
                    {phoneError ? (
                      <ErrorText>Enter a valid 10-digit mobile number.</ErrorText>
                    ) : (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        My Orders shows orders placed with this number.
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button type="submit" className="h-10 px-4">
                    Save changes
                  </Button>
                  {saved ? (
                    <p role="status" className="text-sm font-medium text-success">
                      Details updated.
                    </p>
                  ) : null}
                </div>

                <p className="mt-5 rounded-lg bg-muted px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
                  In this prototype, your details, orders and vault are kept only for the
                  current browser session. No real account or authentication is connected
                  yet.
                </p>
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
              &ldquo;{deleteTarget?.name}&rdquo; will be removed from your Document Vault.
              This cannot be undone in this prototype.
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
