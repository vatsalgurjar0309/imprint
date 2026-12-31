'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Database,
  HardDrive,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { TwoStepDeleteDialog } from '@/components/dashboard/two-step-delete-dialog'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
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
  'Deleting files only erases documents from storage — customer details and billing records always stay intact.',
]

interface StorageStats {
  mode: 'dedicated' | 'central'
  supabaseUrl: string
  dbBytes: number
  storageBytes: number
  totalUsedBytes: number
  quotaMb: number
  quotaBytes: number
  percentUsed: number
  remainingBytes: number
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
  confirmSummary: string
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
  if (bytes <= 0) return '0 KB'
  const kb = Math.max(1, Math.round(bytes / 1024))
  return formatFileSize(kb)
}

export function ShopSettings() {
  const {
    shop,
    settings,
    ownerMode,
    updateSettings,
    rotateCounterPin,
    updateShop,
    refreshOrders,
  } = useStore()

  const [name, setName] = useState(shop.name)
  const [phone, setPhone] = useState(shop.phone)
  const [address, setAddress] = useState(shop.address)
  const [hours, setHours] = useState(shop.hours)
  const [profileAttempted, setProfileAttempted] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [retentionSaved, setRetentionSaved] = useState(false)
  const [limitsSaved, setLimitsSaved] = useState(false)

  const [storageStats, setStorageStats] = useState<StorageStats | null>(null)
  const [loadingStats, setLoadingStats] = useState(false)
  const [purgeConfirm, setPurgeConfirm] = useState<PurgeConfirmation | null>(null)
  const [purging, setPurging] = useState(false)
  const [purgeNotice, setPurgeNotice] = useState('')
  const [purgeError, setPurgeError] = useState('')

  // Contact Admin form for database changes
  const [showDbRequest, setShowDbRequest] = useState(false)
  const [dbRequestMsg, setDbRequestMsg] = useState('')
  const [sendingDbReq, setSendingDbReq] = useState(false)
  const [dbReqNotice, setDbReqNotice] = useState('')

  // Fake order protection (GPS + Counter PIN)
  const [latInput, setLatInput] = useState(
    settings.shopLatitude != null ? String(settings.shopLatitude) : '',
  )
  const [lngInput, setLngInput] = useState(
    settings.shopLongitude != null ? String(settings.shopLongitude) : '',
  )
  const [locBusy, setLocBusy] = useState(false)
  const [presenceMsg, setPresenceMsg] = useState('')
  const [rotatingPin, setRotatingPin] = useState(false)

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
      if (json.stats) {
        setStorageStats(json.stats as StorageStats)
      } else {
        await loadStorageStats()
      }
      setPurgeNotice(
        deletedCount > 0
          ? `Permanently deleted ${deletedCount} ${
              deletedCount === 1 ? 'file' : 'files'
            } (${formatBytesToDisplay(freedBytes)} freed). Customer records preserved.`
          : 'No matching files needed deletion.',
      )
      setPurgeConfirm(null)
      await refreshOrders()
    } catch {
      setPurgeError('Network error while deleting files.')
    } finally {
      setPurging(false)
    }
  }

  async function handleSendDbRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSendingDbReq(true)
    setDbReqNotice('')
    try {
      const res = await fetch('/api/owner/request-db-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: dbRequestMsg }),
      })
      const json = await res.json()
      if (res.ok) {
        setDbReqNotice(json.message || 'Request sent to Platform Admin.')
        setDbRequestMsg('')
        setShowDbRequest(false)
      }
    } finally {
      setSendingDbReq(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Manage your shop details, upload limits, storage space, and automatic file cleanup."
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
          title="Order acceptance & file upload limits"
          description="Control ordering availability and how large/many files customers can upload per order."
        />
        <div className="divide-y divide-border">
          <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Accepting orders</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                When this is on, customers can submit new orders from your QR page.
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
                Offer stapling as an optional add-on. Configure pricing on Pricing Settings.
              </p>
            </div>
            <Switch
              aria-label="Offer stapling"
              checked={settings.stapleSupported}
              onCheckedChange={(checked) => updateSettings({ stapleSupported: checked })}
              className="mt-0.5"
            />
          </div>

          <div className="px-4 py-4 sm:px-5">
            <div className="flex items-start gap-2.5">
              <UploadCloud className="mt-0.5 size-4.5 text-primary" aria-hidden="true" />
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">Customer file upload limits</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Increase or decrease the maximum file size and file count customers can
                  send per order.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="max-file-mb"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Max size per file
                    </label>
                    <select
                      id="max-file-mb"
                      value={settings.maxFileSizeMb}
                      onChange={(e) => {
                        updateSettings({ maxFileSizeMb: Number(e.target.value) })
                        setLimitsSaved(true)
                      }}
                      className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {[10, 25, 50, 75, 100].map((mb) => (
                        <option key={mb} value={mb}>
                          {mb} MB per file
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="max-files-order"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Max files per order
                    </label>
                    <select
                      id="max-files-order"
                      value={settings.maxFilesPerOrder}
                      onChange={(e) => {
                        updateSettings({ maxFilesPerOrder: Number(e.target.value) })
                        setLimitsSaved(true)
                      }}
                      className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {[5, 10, 15, 20, 25].map((cnt) => (
                        <option key={cnt} value={cnt}>
                          Up to {cnt} files
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {limitsSaved ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-success">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    Upload limits updated immediately
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </Panel>

      {/* Anti-Fake Order Protection: GPS Coordinates + 4-Digit Counter Code */}
      <Panel>
        <PanelHeader
          title="Fake order protection (GPS & Counter Code)"
          description="Verify customers are physically near your shop before they can upload documents."
        />
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                Require location or 4-digit Counter Code
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                When ON, customers prove they are within your GPS radius — or enter
                Today&apos;s 4-digit Counter Code if their phone GPS fails indoors.
              </p>
            </div>
            <Switch
              aria-label="Require presence check"
              checked={settings.requirePresenceCheck}
              onCheckedChange={(checked) => {
                updateSettings({ requirePresenceCheck: checked })
                setPresenceMsg(
                  checked
                    ? 'Presence protection turned ON.'
                    : 'Presence protection turned OFF.',
                )
              }}
              className="mt-0.5"
            />
          </div>

          <div className="grid gap-4 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-foreground">
                1. Shop GPS Coordinates
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Stand inside your shop and tap &ldquo;Use My Current Location&rdquo; once.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Input
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  placeholder="Latitude"
                  className="h-9 bg-card font-mono text-xs"
                />
                <Input
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                  placeholder="Longitude"
                  className="h-9 bg-card font-mono text-xs"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={locBusy}
                  onClick={() => {
                    if (!navigator.geolocation) {
                      setPresenceMsg('Browser GPS not supported on this device.')
                      return
                    }
                    setLocBusy(true)
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        const lat = Number(pos.coords.latitude.toFixed(6))
                        const lng = Number(pos.coords.longitude.toFixed(6))
                        setLatInput(String(lat))
                        setLngInput(String(lng))
                        updateSettings({ shopLatitude: lat, shopLongitude: lng })
                        setPresenceMsg(`Saved shop GPS (${lat}, ${lng}).`)
                        setLocBusy(false)
                      },
                      () => {
                        setPresenceMsg('Please allow location permission to capture shop GPS.')
                        setLocBusy(false)
                      },
                      { enableHighAccuracy: true, timeout: 8000 },
                    )
                  }}
                  className="h-8 gap-1.5"
                >
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {locBusy ? 'Reading GPS…' : 'Use My Current Location'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const lat = Number(latInput)
                    const lng = Number(lngInput)
                    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                      setPresenceMsg('Enter valid numeric latitude & longitude.')
                      return
                    }
                    updateSettings({ shopLatitude: lat, shopLongitude: lng })
                    setPresenceMsg('Coordinates saved.')
                  }}
                  className="h-8"
                >
                  Save coords
                </Button>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <label
                  htmlFor="gps-radius"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Allowed radius:
                </label>
                <select
                  id="gps-radius"
                  value={settings.presenceRadiusMeters}
                  onChange={(e) => {
                    updateSettings({ presenceRadiusMeters: Number(e.target.value) })
                    setPresenceMsg('Allowed GPS radius updated.')
                  }}
                  className="h-8 rounded-lg border border-input bg-card px-2 text-xs text-foreground outline-none"
                >
                  <option value={100}>100 meters</option>
                  <option value={200}>200 meters (recommended)</option>
                  <option value={300}>300 meters</option>
                  <option value={500}>500 meters</option>
                </select>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-foreground">
                2. Today&apos;s 4-Digit Counter Code (Fallback)
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Write or show this code at the counter if a customer&apos;s GPS is blocked.
              </p>
              <div className="mt-3 flex items-center gap-3">
                <div className="rounded-lg border border-primary/30 bg-card px-4 py-2 font-mono text-xl font-bold tracking-[0.25em] text-primary">
                  {settings.counterPin ?? '----'}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={rotatingPin}
                  onClick={async () => {
                    setRotatingPin(true)
                    const nextPin = await rotateCounterPin()
                    setRotatingPin(false)
                    if (nextPin) {
                      setPresenceMsg(`Counter Code changed to ${nextPin}.`)
                    }
                  }}
                  className="h-9 gap-1.5"
                >
                  <RefreshCw
                    className={cn('size-3.5', rotatingPin && 'animate-spin')}
                    aria-hidden="true"
                  />
                  New Code
                </Button>
              </div>
            </div>
          </div>

          {presenceMsg ? (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              {presenceMsg}
            </p>
          ) : null}
        </div>
      </Panel>

      {/* Dedicated Shop Database Status (Admin Approval Required) */}
      {ownerMode ? (
        <Panel>
          <PanelHeader
            title="Shop Database Connection"
            description="Your orders and customer files are stored in the Supabase project linked by the Platform Administrator."
          />
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3.5">
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                  <Database className="size-4.5" aria-hidden="true" />
                </div>
                <div>
                  <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                    {storageStats?.mode === 'dedicated'
                      ? 'Dedicated Shop Supabase Connected'
                      : 'Default Platform Storage'}
                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      <Lock className="size-3" aria-hidden="true" />
                      Admin managed
                    </span>
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    {storageStats?.supabaseUrl || 'Configured by Platform Admin'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowDbRequest((v) => !v)}
              >
                Request Database Change
              </Button>
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              Editing a shop&apos;s Supabase URL or API credentials requires Platform
              Administrator approval to protect order data. Please contact your Admin or
              submit a request below.
            </p>

            {showDbRequest ? (
              <form
                onSubmit={handleSendDbRequest}
                className="flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3.5"
              >
                <label
                  htmlFor="db-change-msg"
                  className="text-xs font-medium text-foreground"
                >
                  Message to Platform Admin (optional details)
                </label>
                <Textarea
                  id="db-change-msg"
                  rows={2}
                  value={dbRequestMsg}
                  onChange={(e) => setDbRequestMsg(e.target.value)}
                  placeholder="e.g. Please connect my new Supabase project or increase storage quota."
                  className="bg-card"
                />
                <div className="flex items-center gap-2">
                  <Button type="submit" size="sm" disabled={sendingDbReq} className="gap-1.5">
                    <Send className="size-3.5" aria-hidden="true" />
                    {sendingDbReq ? 'Sending…' : 'Send Request to Admin'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowDbRequest(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : null}

            {dbReqNotice ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {dbReqNotice}
              </p>
            ) : null}
          </div>
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader
          title="Storage meter, retention & permanent cleanup"
          description="Monitor how much of your database and file storage is used, and safely erase old customer files."
        />
        <div className="flex flex-col gap-5 p-4 sm:p-5">
          {ownerMode ? (
            <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                    <HardDrive className="size-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      Database &amp; File Storage Usage
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Deleting files frees space immediately while keeping all customer
                      records and billing history intact.
                    </p>
                  </div>
                </div>
                {loadingStats ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                ) : null}
              </div>

              {storageStats ? (
                <>
                  {/* Visual Usage Bar */}
                  <div className="mt-4 rounded-lg border border-border bg-muted/25 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        {formatBytesToDisplay(storageStats.totalUsedBytes)} used of{' '}
                        {formatBytesToDisplay(storageStats.quotaBytes)} ({storageStats.percentUsed}%)
                      </span>
                      <span className="font-medium text-success">
                        {formatBytesToDisplay(storageStats.remainingBytes)} free
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          storageStats.percentUsed >= 85
                            ? 'bg-destructive'
                            : storageStats.percentUsed >= 65
                              ? 'bg-warning'
                              : 'bg-primary',
                        )}
                        style={{ width: `${Math.min(100, Math.max(2, storageStats.percentUsed))}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Database tables: {formatBytesToDisplay(storageStats.dbBytes)} · Uploaded
                      files: {formatBytesToDisplay(storageStats.storageBytes)}
                    </p>
                  </div>

                  <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                      <dt className="text-[11px] font-medium text-muted-foreground">
                        Stored customer files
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
                        Expired &amp; ready to purge
                      </dt>
                      <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
                        {storageStats.expiredFileCount} ({formatBytesToDisplay(storageStats.expiredBytes)})
                      </dd>
                    </div>
                  </dl>
                </>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                {storageStats && storageStats.expiredFileCount > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      setPurgeConfirm({
                        mode: 'expired',
                        label: 'Delete expired files',
                        description: `You are about to permanently erase ${storageStats.expiredFileCount} expired file(s).`,
                        confirmSummary:
                          'All expired customer files will be permanently deleted from storage.',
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
                        label: `Delete files ${item.label.toLowerCase()}`,
                        description: `Delete uploaded files from completed or rejected orders ${item.label.toLowerCase()}.`,
                        confirmSummary: `All finished order files ${item.label.toLowerCase()} will be permanently erased from Supabase Storage.`,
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
                      description: `You are about to delete all ${
                        storageStats?.finishedFileCount ?? 0
                      } file(s) from completed and rejected orders.`,
                      confirmSummary:
                        'Every uploaded file belonging to completed or rejected orders will be permanently deleted. Active queue jobs remain safe.',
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

      <TwoStepDeleteDialog
        open={!!purgeConfirm}
        onOpenChange={(open) => {
          if (!open) setPurgeConfirm(null)
        }}
        title={purgeConfirm?.label ?? 'Delete files'}
        description={purgeConfirm?.description ?? ''}
        confirmSummary={purgeConfirm?.confirmSummary ?? ''}
        busy={purging}
        onConfirm={executePurge}
      />
    </div>
  )
}
