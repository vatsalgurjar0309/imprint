'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Check,
  CheckCircle2,
  HardDrive,
  Loader2,
  Trash2,
} from 'lucide-react'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ErrorText, PageHeader, Panel, PanelHeader } from '@/components/section'
import { formatFileSize } from '@/lib/format'
import type { RetentionDays } from '@/lib/types'
import { cn } from '@/lib/utils'

const RETENTION_OPTIONS: {
  value: RetentionDays
  title: string
  description: string
}[] = [
  {
    value: 0,
    title: 'Immediately after order completion',
    description:
      'Customer files are permanently deleted from storage as soon as you mark an order completed.',
  },
  {
    value: 1,
    title: '1 day after order completion',
    description: 'Files stay available for 1 day after completion, then are permanently deleted.',
  },
  {
    value: 3,
    title: '3 days after order completion',
    description: 'Files stay available for 3 days after completion, then are permanently deleted.',
  },
  {
    value: 4,
    title: '4 days after order completion',
    description: 'Files stay available for 4 days after completion, then are permanently deleted.',
  },
  {
    value: 7,
    title: '7 days after order completion (default)',
    description: 'Files stay available for 7 days after completion, then are permanently deleted.',
  },
]

const PRIVACY_EXPLANATIONS = [
  'Customer documents are stored privately for your shop only while printing.',
  'Files are automatically scheduled for permanent deletion when an order is completed or rejected.',
  'Once permanently deleted, files are erased from Supabase Storage and cannot be downloaded again.',
  'You can permanently purge finished order files manually at any time below.',
]

interface StorageStats {
  activeFileCount: number
  activeBytes: number
  finishedFileCount: number
  finishedBytes: number
  expiredFileCount: number
  expiredBytes: number
}

interface PurgeConfirmation {
  mode: 'expired' | 'older_than'
  days?: number
  label: string
  description: string
}

function retentionSentence(days: RetentionDays): string {
  if (days === 0) {
    return 'Shop-accessible documents are permanently deleted immediately when an order is completed.'
  }
  return `Shop-accessible documents are permanently deleted ${days} ${
    days === 1 ? 'day' : 'days'
  } after an order is completed.`
}

function formatBytesToDisplay(bytes: number): string {
  const kb = Math.max(0, Math.round(bytes / 1024))
  return bytes <= 0 ? '0 KB' : formatFileSize(kb)
}

export function ShopSettings() {
  const { shop, settings, ownerMode, updateSettings, updateShop, refreshOrders } = useStore()

  const [name, setName] = useState(shop.name)
  const [phone, setPhone] = useState(shop.phone)
  const [address, setAddress] = useState(shop.address)
  const [hours, setHours] = useState(shop.hours)
  const [profileAttempted, setProfileAttempted] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [retentionSaved, setRetentionSaved] = useState(false)

  const [storageStats, setStorageStats] = useState<StorageStats | null>(null)
  const [loadingStats, setLoadingStats] = useState(false)
  const [purgeConfirm, setPurgeConfirm] = useState<PurgeConfirmation | null>(null)
  const [purging, setPurging] = useState(false)
  const [purgeNotice, setPurgeNotice] = useState('')
  const [purgeError, setPurgeError] = useState('')

  const loadStorageStats = useCallback(async () => {
    if (!ownerMode) return
    setLoadingStats(true)
    try {
      const res = await fetch('/api/owner/documents/purge', { cache: 'no-store' })
      if (res.ok) {
        const json = (await res.json()) as StorageStats
        setStorageStats(json)
      }
    } finally {
      setLoadingStats(false)
    }
  }, [ownerMode])

  useEffect(() => {
    void loadStorageStats()
  }, [loadStorageStats])

  const nameError = profileAttempted && name.trim().length < 2
  const phoneError = profileAttempted && phone.trim().length < 5
  const addressError = profileAttempted && address.trim().length < 5
  const hoursError = profileAttempted && hours.trim().length < 3

  function handleProfileSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProfileAttempted(true)
    setProfileSaved(false)
    if (
      name.trim().length < 2 ||
      phone.trim().length < 5 ||
      address.trim().length < 5 ||
      hours.trim().length < 3
    ) {
      return
    }
    updateShop({
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      hours: hours.trim(),
    })
    setProfileSaved(true)
  }

  function handleRetentionChange(days: RetentionDays) {
    updateSettings({ retentionDays: days })
    setRetentionSaved(true)
  }

  async function executePurge() {
    if (!purgeConfirm) return
    setPurging(true)
    setPurgeNotice('')
    setPurgeError('')
    try {
      const res = await fetch('/api/owner/documents/purge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: purgeConfirm.mode,
          days: purgeConfirm.days,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setPurgeError(json.error || 'Could not delete files.')
        return
      }
      const deletedCount = Number(json.deletedCount ?? 0)
      const freedBytes = Number(json.freedBytes ?? 0)
      setPurgeNotice(
        deletedCount > 0
          ? `Permanently deleted ${deletedCount} ${
              deletedCount === 1 ? 'file' : 'files'
            } (${formatBytesToDisplay(freedBytes)} freed).`
          : 'No matching files needed deletion.',
      )
      setPurgeConfirm(null)
      await Promise.all([loadStorageStats(), refreshOrders()])
    } catch {
      setPurgeError('Network error while deleting files.')
    } finally {
      setPurging(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Manage your shop details, what customers can order, document retention, and permanent file cleanup."
      />

      <Panel>
        <PanelHeader
          title="Shop profile"
          description="These details appear at the top of your customer ordering page."
        />
        <form onSubmit={handleProfileSave} noValidate className="p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shop-name" className="text-sm font-medium text-foreground">
                Shop name
              </label>
              <Input
                id="shop-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setProfileSaved(false)
                }}
                aria-invalid={nameError}
                className="h-10 bg-card"
              />
              {nameError ? <ErrorText>Please enter your shop name.</ErrorText> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shop-phone" className="text-sm font-medium text-foreground">
                Shop phone
              </label>
              <Input
                id="shop-phone"
                type="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value)
                  setProfileSaved(false)
                }}
                aria-invalid={phoneError}
                className="h-10 bg-card"
              />
              {phoneError ? <ErrorText>Please enter a contact number.</ErrorText> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="shop-address"
                className="text-sm font-medium text-foreground"
              >
                Shop address
              </label>
              <Input
                id="shop-address"
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value)
                  setProfileSaved(false)
                }}
                aria-invalid={addressError}
                className="h-10 bg-card"
              />
              {addressError ? <ErrorText>Please enter the shop address.</ErrorText> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="shop-hours" className="text-sm font-medium text-foreground">
                Operating hours
              </label>
              <Input
                id="shop-hours"
                value={hours}
                onChange={(event) => {
                  setHours(event.target.value)
                  setProfileSaved(false)
                }}
                placeholder="Mon–Sat · 9:00 AM – 8:30 PM"
                aria-invalid={hoursError}
                className="h-10 bg-card"
              />
              {hoursError ? <ErrorText>Please enter your operating hours.</ErrorText> : null}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="submit" className="h-10 px-4">
              Save shop profile
            </Button>
            {profileSaved ? (
              <p
                role="status"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-success"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Shop profile updated
              </p>
            ) : null}
          </div>
        </form>
      </Panel>

      <Panel>
        <PanelHeader
          title="Order acceptance & services"
          description="Control what is available on your ordering page right now."
        />
        <div className="divide-y divide-border">
          <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Accepting orders</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                When this is on, customers can submit new orders from your QR page. When
                it is off, the page shows that the shop is not accepting orders and the
                submit button is disabled.
              </p>
              <p
                className={cn(
                  'mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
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
                {settings.acceptingOrders ? 'Shop is open' : 'New orders are paused'}
              </p>
            </div>
            <Switch
              aria-label="Accepting orders"
              checked={settings.acceptingOrders}
              onCheckedChange={(checked) => updateSettings({ acceptingOrders: checked })}
              className="mt-0.5"
            />
          </div>

          <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Stapling</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Offer stapling as an optional add-on. The charge per copy is configured on
                the Pricing Settings page.
              </p>
            </div>
            <Switch
              aria-label="Offer stapling"
              checked={settings.stapleSupported}
              onCheckedChange={(checked) => updateSettings({ stapleSupported: checked })}
              className="mt-0.5"
            />
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Privacy & automatic file deletion"
          description="Choose how long completed customer files are kept before permanent deletion, or permanently delete old files now."
        />
        <div className="flex flex-col gap-5 p-4 sm:p-5">
          <fieldset>
            <legend className="text-sm font-semibold text-foreground">
              Auto-delete retention period
            </legend>
            <div className="mt-3 flex flex-col gap-2">
              {RETENTION_OPTIONS.map((option) => {
                const selected = settings.retentionDays === option.value
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50',
                      selected
                        ? 'border-primary bg-info-soft'
                        : 'border-border bg-card hover:border-primary/40',
                    )}
                  >
                    <input
                      type="radio"
                      name="retention"
                      value={option.value}
                      checked={selected}
                      onChange={() => handleRetentionChange(option.value)}
                      className="mt-0.5 size-4 shrink-0 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">
                        {option.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                        {option.description}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div
            className="rounded-lg border border-primary/20 bg-info-soft px-4 py-3"
            aria-live="polite"
          >
            <p className="text-sm leading-relaxed text-accent-foreground">
              <span className="font-semibold">Current policy: </span>
              {retentionSentence(settings.retentionDays)}
            </p>
            {retentionSaved ? (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-success">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Retention policy saved
              </p>
            ) : null}
          </div>

          {ownerMode ? (
            <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                    <HardDrive className="size-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      Permanent file cleanup
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Permanently erase customer files from completed and rejected orders to
                      keep storage free. Active orders in your queue are never touched.
                    </p>
                  </div>
                </div>
                {loadingStats ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                ) : null}
              </div>

              {storageStats ? (
                <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                    <dt className="text-[11px] font-medium text-muted-foreground">
                      Total stored files
                    </dt>
                    <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
                      {storageStats.activeFileCount} ({formatBytesToDisplay(storageStats.activeBytes)})
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                    <dt className="text-[11px] font-medium text-muted-foreground">
                      Completed / rejected files
                    </dt>
                    <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
                      {storageStats.finishedFileCount} ({formatBytesToDisplay(storageStats.finishedBytes)})
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                    <dt className="text-[11px] font-medium text-muted-foreground">
                      Due for deletion
                    </dt>
                    <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
                      {storageStats.expiredFileCount} ({formatBytesToDisplay(storageStats.expiredBytes)})
                    </dd>
                  </div>
                </dl>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                {storageStats && storageStats.expiredFileCount > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      setPurgeConfirm({
                        mode: 'expired',
                        label: 'Delete expired files now',
                        description:
                          'This permanently deletes all customer files whose retention period has already expired.',
                      })
                    }
                    className="h-9 gap-1.5 px-3"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Delete expired ({storageStats.expiredFileCount})
                  </Button>
                ) : null}

                {(
                  [
                    { days: 1, label: 'Older than 1 day' },
                    { days: 3, label: 'Older than 3 days' },
                    { days: 4, label: 'Older than 4 days' },
                    { days: 7, label: 'Older than 7 days' },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.days}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!storageStats || storageStats.finishedFileCount === 0}
                    onClick={() =>
                      setPurgeConfirm({
                        mode: 'older_than',
                        days: item.days,
                        label: `Permanently delete files ${item.label.toLowerCase()}`,
                        description: `This permanently deletes all completed or rejected order files from ${item.label.toLowerCase()} out of Supabase Storage.`,
                      })
                    }
                    className="h-9 gap-1.5 px-3"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    {item.label}
                  </Button>
                ))}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!storageStats || storageStats.finishedFileCount === 0}
                  onClick={() =>
                    setPurgeConfirm({
                      mode: 'older_than',
                      days: 0,
                      label: 'Delete all finished order files',
                      description:
                        'This permanently deletes all uploaded files from every completed and rejected order right now. Active queue jobs remain safe.',
                    })
                  }
                  className="h-9 gap-1.5 border-destructive/30 px-3 text-destructive hover:bg-danger-soft hover:text-destructive"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete all finished files
                </Button>
              </div>

              {purgeNotice ? (
                <p
                  role="status"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-success"
                >
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  {purgeNotice}
                </p>
              ) : null}
              {purgeError ? (
                <div className="mt-3">
                  <ErrorText>{purgeError}</ErrorText>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <p className="text-sm font-semibold text-foreground">
              How document storage works
            </p>
            <ul className="mt-3 flex flex-col gap-2.5">
              {PRIVACY_EXPLANATIONS.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
                >
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      <Dialog
        open={!!purgeConfirm}
        onOpenChange={(open) => {
          if (!open && !purging) setPurgeConfirm(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{purgeConfirm?.label}</DialogTitle>
            <DialogDescription>{purgeConfirm?.description}</DialogDescription>
          </DialogHeader>
          <p className="rounded-lg border border-destructive/20 bg-danger-soft px-3 py-2 text-xs leading-relaxed text-destructive">
            Permanent deletion cannot be undone. Order records and billing totals are
            kept for your history.
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={purging}
              onClick={() => setPurgeConfirm(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={purging}
              onClick={executePurge}
              className="gap-1.5"
            >
              {purging ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Deleting…
                </>
              ) : (
                <>
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete permanently
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
