'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { QRCodeCanvas } from 'qrcode.react'
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  HardDrive,
  KeyRound,
  Loader2,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react'
import { StatCard } from '@/components/dashboard/stat-card'
import { PageHeader, Panel, PanelHeader } from '@/components/section'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatCurrency, formatDate, formatDateTime, formatFileSize } from '@/lib/format'
import type { ShopStorageStats } from '@/lib/storage/stats'
import { SHOP_SUPABASE_SETUP_SQL } from '@/lib/supabase/shop-setup-sql'
import { cn } from '@/lib/utils'

export interface ShopDetailData {
  shop: {
    id: string
    shop_code: string
    name: string
    slug: string
    description: string | null
    address: string
    city: string
    state: string
    pincode: string
    contact_number: string
    operating_hours: string
    logo_url: string | null
    status: 'active' | 'suspended' | 'deleted'
    created_at: string
  }
  owner: {
    id: string
    full_name: string
    email: string | null
    phone_number: string | null
  } | null
  stats: {
    totalOrders: number
    activeOrders: number
    completedOrders: number
    totalRevenue: number
    uniqueCustomers: number
  }
  recentOrders: {
    id: string
    order_number: string
    customer_name: string
    status: string
    estimated_amount: number
    created_at: string
  }[]
  databaseConnection: {
    supabaseUrl: string
    publishableKey: string
    keyLast4: string
    isActive: boolean
    lastVerifiedAt: string | null
    lastError: string | null
  } | null
  storageStats: ShopStorageStats
}

export function ShopDetailView({ data }: { data: ShopDetailData }) {
  const router = useRouter()
  const [shop, setShop] = useState(data.shop)
  const [origin, setOrigin] = useState('')
  const qrRef = useRef<HTMLCanvasElement>(null)

  // Editable shop fields
  const [name, setName] = useState(data.shop.name)
  const [contactNumber, setContactNumber] = useState(data.shop.contact_number)
  const [address, setAddress] = useState(data.shop.address)
  const [city, setCity] = useState(data.shop.city)
  const [state, setState] = useState(data.shop.state)
  const [pincode, setPincode] = useState(data.shop.pincode)
  const [operatingHours, setOperatingHours] = useState(data.shop.operating_hours)
  const [description, setDescription] = useState(data.shop.description ?? '')

  const [saving, setSaving] = useState(false)
  const [busyStatus, setBusyStatus] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [tempPassword, setTempPassword] = useState('')
  const [recoveryLink, setRecoveryLink] = useState<string | null>(null)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )

  // Dedicated Supabase & storage monitor state
  const [dbConn, setDbConn] = useState(data.databaseConnection)
  const [storageStats, setStorageStats] = useState(data.storageStats)
  const [dbUrl, setDbUrl] = useState(data.databaseConnection?.supabaseUrl ?? '')
  const [dbPubKey, setDbPubKey] = useState(data.databaseConnection?.publishableKey ?? '')
  const [dbSecretKey, setDbSecretKey] = useState('')
  const [quotaMb, setQuotaMb] = useState(data.storageStats.quotaMb)
  const [dbBusy, setDbBusy] = useState(false)
  const [dbMessage, setDbMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [sqlModalOpen, setSqlModalOpen] = useState(false)
  const [copiedSql, setCopiedSql] = useState(false)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  function fmtBytes(bytes: number) {
    if (bytes <= 0) return '0 KB'
    return formatFileSize(Math.max(1, Math.round(bytes / 1024)))
  }

  async function handleDatabaseAction(action: 'test' | 'save' | 'update_quota') {
    setDbBusy(true)
    setDbMessage(null)
    try {
      const res = await fetch(`/api/admin/shops/${shop.id}/database`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          supabaseUrl: dbUrl,
          publishableKey: dbPubKey,
          serviceRoleKey: dbSecretKey,
          storageQuotaMb: Number(quotaMb),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setDbMessage({ ok: false, text: json.error || json.message || 'Action failed.' })
        return
      }
      if (json.connection) setDbConn(json.connection)
      if (json.storageStats) setStorageStats(json.storageStats)
      if (action === 'save') setDbSecretKey('')
      setDbMessage({
        ok: true,
        text: json.message || (action === 'update_quota' ? 'Storage quota updated.' : 'Success!'),
      })
      router.refresh()
    } catch {
      setDbMessage({ ok: false, text: 'Network error communicating with database endpoint.' })
    } finally {
      setDbBusy(false)
    }
  }

  async function handleDisconnectDb() {
    setDbBusy(true)
    setDbMessage(null)
    try {
      const res = await fetch(`/api/admin/shops/${shop.id}/database`, { method: 'DELETE' })
      const json = await res.json()
      if (res.ok) {
        setDbConn(null)
        setDbUrl('')
        setDbPubKey('')
        setDbSecretKey('')
        if (json.storageStats) setStorageStats(json.storageStats)
        setDbMessage({ ok: true, text: 'Reverted shop to platform default storage.' })
        router.refresh()
      }
    } finally {
      setDbBusy(false)
    }
  }

  const publicUrl = `${origin || 'https://printflow.app'}/shop/${shop.slug}`

  async function handleSaveDetails(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/shops/${shop.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          contactNumber,
          address,
          city,
          state,
          pincode,
          operatingHours,
          description: description || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Failed to update shop.' })
        return
      }
      setShop(json.shop)
      setFeedback({ type: 'success', text: 'Shop details updated.' })
      router.refresh()
    } catch {
      setFeedback({ type: 'error', text: 'Network error while saving shop details.' })
    } finally {
      setSaving(false)
    }
  }

  async function toggleStatus() {
    const nextStatus = shop.status === 'active' ? 'suspended' : 'active'
    setBusyStatus(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/shops/${shop.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Failed to update status.' })
        return
      }
      setShop(json.shop)
      setFeedback({
        type: 'success',
        text:
          nextStatus === 'suspended'
            ? 'Shop suspended. New orders and owner dashboard access are blocked.'
            : 'Shop reactivated.',
      })
      router.refresh()
    } catch {
      setFeedback({ type: 'error', text: 'Network error updating status.' })
    } finally {
      setBusyStatus(false)
    }
  }

  async function handleDelete() {
    setBusyStatus(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/shops/${shop.id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Cannot delete shop.' })
        return
      }
      router.push('/admin/shops')
      router.refresh()
    } catch {
      setFeedback({ type: 'error', text: 'Network error while deleting shop.' })
    } finally {
      setBusyStatus(false)
    }
  }

  async function handleResetPassword(mode: 'recovery_link' | 'temporary_password') {
    if (!data.owner?.email) return
    setResetBusy(true)
    setFeedback(null)
    setRecoveryLink(null)
    try {
      const res = await fetch('/api/admin/owners/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerUserId: data.owner.id,
          ownerEmail: data.owner.email,
          mode,
          temporaryPassword: mode === 'temporary_password' ? tempPassword : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Password reset failed.' })
        return
      }
      if (mode === 'temporary_password') {
        setTempPassword('')
        setFeedback({
          type: 'success',
          text: 'Owner password updated securely via Supabase Auth.',
        })
      } else {
        setRecoveryLink(json.actionLink ?? null)
        setFeedback({
          type: 'success',
          text: 'One-time password reset link generated.',
        })
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error resetting password.' })
    } finally {
      setResetBusy(false)
    }
  }

  function downloadQr() {
    if (!qrRef.current) return
    const link = document.createElement('a')
    link.href = qrRef.current.toDataURL('image/png')
    link.download = `${shop.slug}-qr-code.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <Link
          href="/admin/shops"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Manage Shops
        </Link>
      </div>

      <PageHeader
        title={shop.name}
        description={`${shop.shop_code} · Registered ${formatDate(new Date(shop.created_at).getTime())} · /shop/${shop.slug}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold',
                shop.status === 'active'
                  ? 'border-success/25 bg-success-soft text-success'
                  : 'border-destructive/20 bg-danger-soft text-destructive',
              )}
            >
              {shop.status === 'active' ? 'Active' : 'Suspended'}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={busyStatus}
              onClick={toggleStatus}
              className={cn(
                'h-9 gap-1.5 px-3.5',
                shop.status === 'active'
                  ? 'border-warning/30 text-warning hover:bg-warning-soft'
                  : 'border-success/30 text-success hover:bg-success-soft',
              )}
            >
              {shop.status === 'active' ? (
                <>
                  <Ban className="size-4" aria-hidden="true" />
                  Suspend Shop
                </>
              ) : (
                <>
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Reactivate Shop
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busyStatus}
              onClick={handleDelete}
              className="h-9 gap-1.5 border-destructive/30 px-3 text-destructive hover:bg-danger-soft"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </Button>
          </div>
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

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Total Orders"
          value={String(data.stats.totalOrders)}
          hint={`${data.stats.activeOrders} active in queue`}
          icon={ShoppingBag}
        />
        <StatCard
          label="Completed Orders"
          value={String(data.stats.completedOrders)}
          hint="Successfully handed over"
          icon={CheckCircle2}
        />
        <StatCard
          label="Shop Revenue"
          value={formatCurrency(data.stats.totalRevenue)}
          hint="Across completed orders"
          icon={ShoppingBag}
        />
        <StatCard
          label="Customers"
          value={String(data.stats.uniqueCustomers)}
          hint="Distinct customers served"
          icon={Users}
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel>
          <PanelHeader
            title="Edit Shop Information"
            description="Changes take effect immediately on the shop's public ordering page."
          />
          <form onSubmit={handleSaveDetails} className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-name" className="text-sm font-medium text-foreground">
                Shop Name
              </label>
              <Input
                id="edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="h-10 bg-card"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-contact" className="text-sm font-medium text-foreground">
                Contact Number
              </label>
              <Input
                id="edit-contact"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                required
                className="h-10 bg-card"
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="edit-address" className="text-sm font-medium text-foreground">
                Address
              </label>
              <Input
                id="edit-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                className="h-10 bg-card"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-city" className="text-sm font-medium text-foreground">
                City
              </label>
              <Input
                id="edit-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                className="h-10 bg-card"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-state" className="text-sm font-medium text-foreground">
                  State
                </label>
                <Input
                  id="edit-state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  required
                  className="h-10 bg-card"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-pincode" className="text-sm font-medium text-foreground">
                  PIN Code
                </label>
                <Input
                  id="edit-pincode"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  required
                  className="h-10 bg-card"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="edit-hours" className="text-sm font-medium text-foreground">
                Operating Hours
              </label>
              <Input
                id="edit-hours"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                className="h-10 bg-card"
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="edit-desc" className="text-sm font-medium text-foreground">
                Description
              </label>
              <Textarea
                id="edit-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="bg-card"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" className="h-10 px-4" disabled={saving}>
                {saving ? 'Saving changes…' : 'Save shop changes'}
              </Button>
            </div>
          </form>
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel>
            <PanelHeader
              title="Public URL & QR Code"
              description="Unique ordering link for this tenant."
            />
            <div className="flex flex-col items-center gap-4 p-4 sm:p-5">
              <div className="rounded-xl border border-border bg-background p-3">
                <QRCodeCanvas
                  ref={qrRef}
                  value={publicUrl}
                  size={512}
                  level="M"
                  fgColor="#1f2328"
                  bgColor="#ffffff"
                  marginSize={2}
                  style={{ width: 156, height: 156 }}
                />
              </div>
              <code className="w-full rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs break-all text-foreground">
                {publicUrl}
              </code>
              <div className="grid w-full grid-cols-2 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={downloadQr}>
                  <Download className="size-3.5" aria-hidden="true" />
                  Download
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(publicUrl)
                    setCopiedUrl(true)
                    window.setTimeout(() => setCopiedUrl(false), 2000)
                  }}
                >
                  {copiedUrl ? (
                    <Check className="size-3.5 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {copiedUrl ? 'Copied' : 'Copy URL'}
                </Button>
              </div>
              <Link
                href={`/shop/${shop.slug}`}
                className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'w-full gap-1.5')}
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Open public shop page
              </Link>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Shop Owner Account"
              description="Manage owner credentials securely."
            />
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              {data.owner ? (
                <>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {data.owner.full_name}
                    </p>
                    <p className="text-xs text-muted-foreground">{data.owner.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {data.owner.phone_number || 'No mobile recorded'}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={resetBusy}
                    onClick={() => handleResetPassword('recovery_link')}
                    className="h-9 gap-1.5"
                  >
                    <KeyRound className="size-3.5" aria-hidden="true" />
                    Generate password reset link
                  </Button>

                  {recoveryLink ? (
                    <div className="rounded-lg border border-primary/20 bg-info-soft p-3">
                      <p className="text-xs font-medium text-accent-foreground">
                        One-time recovery link:
                      </p>
                      <code className="mt-1 block truncate font-mono text-[11px] text-foreground">
                        {recoveryLink}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="mt-2"
                        onClick={() => navigator.clipboard.writeText(recoveryLink)}
                      >
                        Copy link
                      </Button>
                    </div>
                  ) : null}

                  <div className="border-t border-border pt-3">
                    <label
                      htmlFor="temp-pass"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Or set temporary password (min 8 chars)
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <Input
                        id="temp-pass"
                        type="password"
                        autoComplete="new-password"
                        value={tempPassword}
                        onChange={(e) => setTempPassword(e.target.value)}
                        placeholder="New password"
                        className="h-9 bg-card"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={resetBusy || tempPassword.length < 8}
                        onClick={() => handleResetPassword('temporary_password')}
                        className="h-9 shrink-0"
                      >
                        Set
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No owner assigned yet.</p>
              )}
            </div>
          </Panel>
        </div>
      </div>

      <Panel>
        <PanelHeader
          title="Dedicated Supabase & Storage Usage"
          description="Only the Platform Admin can edit a shop's Supabase URL and keys. Run the one-click SQL script in the new Supabase project, then connect it here."
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSqlModalOpen(true)}
              className="h-8 gap-1.5 px-3"
            >
              <Database className="size-3.5" aria-hidden="true" />
              View / Copy Setup SQL
            </Button>
          }
        />
        <div className="flex flex-col gap-5 p-4 sm:p-5">
          {/* Live usage meter */}
          <div className="rounded-xl border border-border bg-muted/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="size-4 text-primary" aria-hidden="true" />
                <span className="text-sm font-semibold text-foreground">
                  {storageStats.mode === 'dedicated'
                    ? 'Connected to Dedicated Shop Supabase'
                    : 'Using Central Platform Supabase'}
                </span>
              </div>
              <span className="tabular text-xs font-semibold text-foreground">
                {fmtBytes(storageStats.totalUsedBytes)} / {fmtBytes(storageStats.quotaBytes)} (
                {storageStats.percentUsed}%)
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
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
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
              <span>
                DB Tables: {fmtBytes(storageStats.dbBytes)} · Uploaded Files (
                {storageStats.activeFileCount}): {fmtBytes(storageStats.storageBytes)}
              </span>
              <span className="font-medium text-success">
                {fmtBytes(storageStats.remainingBytes)} empty / free
              </span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="db-url" className="text-xs font-medium text-foreground">
                Supabase Project URL
              </label>
              <Input
                id="db-url"
                value={dbUrl}
                onChange={(e) => setDbUrl(e.target.value)}
                placeholder="https://xxxxx.supabase.co"
                className="h-9 bg-card font-mono text-xs"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="db-quota" className="text-xs font-medium text-foreground">
                Storage Quota Plan
              </label>
              <div className="flex gap-2">
                <select
                  id="db-quota"
                  value={quotaMb}
                  onChange={(e) => setQuotaMb(Number(e.target.value))}
                  className="h-9 flex-1 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value={1024}>1 GB (Free Plan)</option>
                  <option value={5120}>5 GB</option>
                  <option value={25600}>25 GB</option>
                  <option value={102400}>100 GB (Pro Plan)</option>
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={dbBusy}
                  onClick={() => void handleDatabaseAction('update_quota')}
                  className="h-9"
                >
                  Set Quota
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="db-pub" className="text-xs font-medium text-foreground">
                Publishable / Anon Key
              </label>
              <Input
                id="db-pub"
                value={dbPubKey}
                onChange={(e) => setDbPubKey(e.target.value)}
                placeholder="sb_publishable_... or anon key"
                className="h-9 bg-card font-mono text-xs"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="db-sec" className="text-xs font-medium text-foreground">
                Secret / Service Role Key{' '}
                {dbConn?.keyLast4 ? (
                  <span className="font-normal text-muted-foreground">
                    (saved ending in ••••{dbConn.keyLast4})
                  </span>
                ) : null}
              </label>
              <Input
                id="db-sec"
                type="password"
                autoComplete="new-password"
                value={dbSecretKey}
                onChange={(e) => setDbSecretKey(e.target.value)}
                placeholder={
                  dbConn?.keyLast4
                    ? 'Leave blank to keep saved key'
                    : 'Paste secret / service_role key'
                }
                className="h-9 bg-card font-mono text-xs"
              />
            </div>
          </div>

          {dbMessage ? (
            <p
              className={cn(
                'flex items-center gap-1.5 text-xs font-medium',
                dbMessage.ok ? 'text-success' : 'text-destructive',
              )}
            >
              {dbMessage.ok ? (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-4" aria-hidden="true" />
              )}
              {dbMessage.text}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={dbBusy || !dbUrl}
              onClick={() => void handleDatabaseAction('test')}
              className="h-9 gap-1.5"
            >
              {dbBusy ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Test Connection
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={dbBusy || !dbUrl}
              onClick={() => void handleDatabaseAction('save')}
              className="h-9 gap-1.5"
            >
              Save Dedicated Supabase
            </Button>
            {dbConn ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={dbBusy}
                onClick={() => void handleDisconnectDb()}
                className="h-9 text-destructive hover:bg-danger-soft hover:text-destructive"
              >
                Revert to Default
              </Button>
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Recent Shop Orders"
          description="Latest orders recorded for this shop (read-only platform view)."
        />
        {data.recentOrders.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No orders placed at this shop yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium sm:pl-5">Order ID</th>
                  <th className="px-3 py-2.5 font-medium">Customer</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 text-right font-medium sm:pr-5">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-2.5 font-mono text-xs sm:pl-5">
                      {order.order_number}
                    </td>
                    <td className="px-3 py-2.5 text-sm">{order.customer_name}</td>
                    <td className="px-3 py-2.5 text-xs capitalize">{order.status}</td>
                    <td className="tabular px-3 py-2.5 text-right text-sm font-medium">
                      {formatCurrency(Number(order.estimated_amount))}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-muted-foreground sm:pr-5">
                      {formatDateTime(new Date(order.created_at).getTime())}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog open={sqlModalOpen} onOpenChange={setSqlModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>One-Click Dedicated Shop Supabase SQL</DialogTitle>
            <DialogDescription>
              Copy and run this single SQL script inside the new shop&apos;s Supabase SQL
              Editor to create all customer/order tables, private storage bucket, and
              storage meter RPC.
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-[380px] overflow-auto rounded-lg border border-border bg-muted p-3 font-mono text-[11px] leading-relaxed text-foreground">
            {SHOP_SUPABASE_SETUP_SQL}
          </pre>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(SHOP_SUPABASE_SETUP_SQL)
                setCopiedSql(true)
                window.setTimeout(() => setCopiedSql(false), 2000)
              }}
              className="gap-1.5"
            >
              {copiedSql ? (
                <Check className="size-4 text-success" aria-hidden="true" />
              ) : (
                <Copy className="size-4" aria-hidden="true" />
              )}
              {copiedSql ? 'Copied SQL' : 'Copy Setup SQL'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
