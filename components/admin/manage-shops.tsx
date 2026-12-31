'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Eye,
  PlusCircle,
  RefreshCw,
  Search,
  Store,
  Trash2,
} from 'lucide-react'
import { EmptyState, PageHeader, Panel, PanelHeader } from '@/components/section'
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
import { formatDate, formatFileSize } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface AdminShopRow {
  id: string
  shop_code: string
  name: string
  slug: string
  city: string
  state: string
  contact_number: string
  status: 'active' | 'suspended' | 'deleted'
  created_at: string
  order_count: number
  owner: {
    id: string
    full_name: string
    email: string | null
    phone_number: string | null
  } | null
  storage?: {
    mode: 'dedicated' | 'central'
    totalUsedBytes: number
    quotaBytes: number
    percentUsed: number
    activeFileCount: number
  } | null
}

export function ManageShops({ initialShops }: { initialShops: AdminShopRow[] }) {
  const router = useRouter()
  const [shops, setShops] = useState<AdminShopRow[]>(initialShops)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )
  const [deleteTarget, setDeleteTarget] = useState<AdminShopRow | null>(null)

  const query = search.trim().toLowerCase()
  const filtered = shops.filter((shop) => {
    const matchesStatus = statusFilter === 'all' || shop.status === statusFilter
    const matchesQuery =
      query.length === 0 ||
      shop.name.toLowerCase().includes(query) ||
      shop.shop_code.toLowerCase().includes(query) ||
      shop.city.toLowerCase().includes(query) ||
      (shop.owner?.full_name ?? '').toLowerCase().includes(query) ||
      (shop.owner?.email ?? '').toLowerCase().includes(query) ||
      (shop.owner?.phone_number ?? '').includes(query)
    return matchesStatus && matchesQuery
  })

  async function toggleStatus(shop: AdminShopRow) {
    const nextStatus = shop.status === 'active' ? 'suspended' : 'active'
    setBusyId(shop.id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/shops/${shop.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Failed to update shop status.' })
        return
      }
      setShops((current) =>
        current.map((item) =>
          item.id === shop.id ? { ...item, status: nextStatus } : item,
        ),
      )
      setFeedback({
        type: 'success',
        text:
          nextStatus === 'suspended'
            ? `${shop.name} has been suspended. Historical records are preserved.`
            : `${shop.name} has been reactivated.`,
      })
      router.refresh()
    } catch {
      setFeedback({ type: 'error', text: 'Network error while updating shop status.' })
    } finally {
      setBusyId(null)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/shops/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Cannot delete shop.' })
        setDeleteTarget(null)
        return
      }
      setShops((current) => current.filter((item) => item.id !== deleteTarget.id))
      setFeedback({ type: 'success', text: `${deleteTarget.name} was deleted.` })
      setDeleteTarget(null)
      router.refresh()
    } catch {
      setFeedback({ type: 'error', text: 'Network error while deleting shop.' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Manage Shops"
        description="View registered photocopy shops, inspect details, suspend or reactivate accounts."
        actions={
          <Link
            href="/admin/shops/new"
            className={cn(buttonVariants(), 'h-9 gap-1.5 px-3.5')}
          >
            <PlusCircle className="size-4" aria-hidden="true" />
            Add New Shop
          </Link>
        }
      />

      {feedback ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-sm font-medium',
            feedback.type === 'success'
              ? 'border-success/25 bg-success-soft text-success'
              : 'border-destructive/20 bg-danger-soft text-destructive',
          )}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <Panel>
        <PanelHeader
          title={`${filtered.length} ${filtered.length === 1 ? 'shop' : 'shops'}`}
          description="Each shop runs as an isolated tenant with its own owner, pricing, QR code, and orders."
          actions={
            <>
              <div className="relative w-full sm:w-60">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search shop, ID, owner, city"
                  aria-label="Search shops"
                  className="h-9 bg-card pl-8"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')
                }
                aria-label="Filter shops by status"
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </>
          }
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Store className="size-5" aria-hidden="true" />}
            title={shops.length === 0 ? 'No shops registered yet' : 'No shops match your filters'}
            description={
              shops.length === 0
                ? 'Create the first shop to onboard a shop owner.'
                : 'Try adjusting your search query or status filter.'
            }
            action={
              shops.length === 0 ? (
                <Link href="/admin/shops/new" className={cn(buttonVariants(), 'h-9 px-3.5')}>
                  Add New Shop
                </Link>
              ) : (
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
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium sm:pl-5">
                    Shop
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">
                    Owner
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">
                    Mobile
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium xl:table-cell">
                    Database &amp; Storage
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
                {filtered.map((shop) => (
                  <tr key={shop.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3 sm:pl-5">
                      <Link
                        href={`/admin/shops/${shop.id}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {shop.name}
                      </Link>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {shop.shop_code} · /shop/{shop.slug}
                      </p>
                    </td>
                    <td className="hidden px-3 py-3 md:table-cell">
                      <p className="text-sm text-foreground">
                        {shop.owner?.full_name ?? 'Unassigned'}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {shop.owner?.email ?? '—'}
                      </p>
                    </td>
                    <td className="tabular hidden px-3 py-3 text-xs text-muted-foreground lg:table-cell">
                      {shop.owner?.phone_number || shop.contact_number}
                    </td>
                    <td className="hidden px-3 py-3 text-xs whitespace-nowrap text-muted-foreground xl:table-cell">
                      {shop.storage ? (
                        <div className="min-w-[145px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground">
                              {shop.storage.mode === 'dedicated' ? 'Dedicated DB' : 'Platform'}
                            </span>
                            <span className="tabular">{shop.storage.percentUsed}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                shop.storage.percentUsed >= 85
                                  ? 'bg-destructive'
                                  : shop.storage.percentUsed >= 65
                                    ? 'bg-warning'
                                    : 'bg-primary',
                              )}
                              style={{
                                width: `${Math.min(100, Math.max(3, shop.storage.percentUsed))}%`,
                              }}
                            />
                          </div>
                          <p className="mt-0.5 text-[11px]">
                            {formatFileSize(Math.max(1, Math.round(shop.storage.totalUsedBytes / 1024)))} /{' '}
                            {formatFileSize(Math.round(shop.storage.quotaBytes / 1024))}
                          </p>
                        </div>
                      ) : (
                        formatDate(new Date(shop.created_at).getTime())
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium',
                          shop.status === 'active'
                            ? 'border-success/25 bg-success-soft text-success'
                            : 'border-destructive/20 bg-danger-soft text-destructive',
                        )}
                      >
                        <span
                          className={cn(
                            'size-1.5 rounded-full',
                            shop.status === 'active' ? 'bg-success' : 'bg-destructive',
                          )}
                          aria-hidden="true"
                        />
                        {shop.status === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3 sm:pr-5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/admin/shops/${shop.id}`}
                          className={cn(
                            buttonVariants({ variant: 'outline', size: 'sm' }),
                            'h-7 gap-1 px-2.5',
                          )}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          View
                        </Link>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId === shop.id}
                          onClick={() => toggleStatus(shop)}
                          className={cn(
                            'h-7 gap-1 px-2.5',
                            shop.status === 'active'
                              ? 'border-warning/30 text-warning hover:bg-warning-soft'
                              : 'border-success/30 text-success hover:bg-success-soft',
                          )}
                        >
                          {shop.status === 'active' ? (
                            <>
                              <Ban className="size-3.5" aria-hidden="true" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <RefreshCw className="size-3.5" aria-hidden="true" />
                              Reactivate
                            </>
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${shop.name}`}
                          disabled={busyId === shop.id}
                          onClick={() => setDeleteTarget(shop)}
                          className="text-muted-foreground hover:bg-danger-soft hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
            <DialogDescription>
              {deleteTarget && deleteTarget.order_count > 0
                ? `This shop has ${deleteTarget.order_count} existing order(s). Permanent deletion is blocked to protect order history — suspend the shop instead.`
                : 'This will permanently remove the shop record, pricing, and settings. This action cannot be undone.'}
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
            {deleteTarget && deleteTarget.order_count > 0 ? (
              <Button
                type="button"
                className="h-9 px-3.5"
                onClick={() => {
                  const target = deleteTarget
                  setDeleteTarget(null)
                  if (target.status === 'active') toggleStatus(target)
                }}
              >
                Suspend instead
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                disabled={busyId === deleteTarget?.id}
                className="h-9 px-3.5"
                onClick={confirmDelete}
              >
                Delete shop
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
