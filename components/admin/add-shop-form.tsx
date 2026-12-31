'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { QRCodeCanvas } from 'qrcode.react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Store,
} from 'lucide-react'
import { PageHeader, Panel, PanelHeader } from '@/components/section'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SHOP_SUPABASE_SETUP_SQL } from '@/lib/supabase/shop-setup-sql'
import { cn } from '@/lib/utils'

function previewSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return base || 'your-shop-slug'
}

interface CreatedResult {
  shop: {
    id: string
    shop_code: string
    name: string
    slug: string
  }
  publicUrl: string
  setupActionLink: string | null
}

export function AddShopForm() {
  const [name, setName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [ownerPhone, setOwnerPhone] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [pincode, setPincode] = useState('')
  const [contactNumber, setContactNumber] = useState('')
  const [operatingHours, setOperatingHours] = useState('Mon–Sat · 9:00 AM – 8:30 PM')
  const [description, setDescription] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [passwordSetupMode, setPasswordSetupMode] = useState<'invite' | 'temporary_password'>(
    'invite',
  )
  const [initialPassword, setInitialPassword] = useState('')
  const [supabaseUrl, setSupabaseUrl] = useState('')
  const [publishableKey, setPublishableKey] = useState('')
  const [serviceRoleKey, setServiceRoleKey] = useState('')
  const [storageQuotaMb, setStorageQuotaMb] = useState(1024)
  const [copiedSetupSql, setCopiedSetupSql] = useState(false)
  const [testingDb, setTestingDb] = useState(false)
  const [dbTestFeedback, setDbTestFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<CreatedResult | null>(null)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [copiedSetup, setCopiedSetup] = useState(false)
  const qrRef = useRef<HTMLCanvasElement>(null)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (
      !name.trim() ||
      !ownerName.trim() ||
      !ownerEmail.trim() ||
      !ownerPhone.trim() ||
      !address.trim() ||
      !city.trim() ||
      !state.trim() ||
      !pincode.trim() ||
      !contactNumber.trim()
    ) {
      setError('Please complete all required shop and owner fields.')
      return
    }

    if (passwordSetupMode === 'temporary_password' && initialPassword.length < 8) {
      setError('Initial password must be at least 8 characters long.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/admin/shops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          ownerName,
          ownerEmail,
          ownerPhone,
          address,
          city,
          state,
          pincode,
          contactNumber,
          operatingHours,
          description,
          logoUrl,
          passwordSetupMode,
          initialPassword:
            passwordSetupMode === 'temporary_password' ? initialPassword : undefined,
          ...(supabaseUrl.trim() && serviceRoleKey.trim()
            ? {
                supabaseUrl: supabaseUrl.trim(),
                publishableKey: publishableKey.trim(),
                serviceRoleKey: serviceRoleKey.trim(),
                storageQuotaMb,
              }
            : {}),
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to register shop.')
        return
      }

      setCreated(data)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError('Network error while creating shop.')
    } finally {
      setSubmitting(false)
    }
  }

  function downloadQr() {
    if (!qrRef.current || !created) return
    const link = document.createElement('a')
    link.href = qrRef.current.toDataURL('image/png')
    link.download = `${created.shop.slug}-qr.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  async function handleTestDedicatedDb() {
    setTestingDb(true)
    setDbTestFeedback(null)
    try {
      const res = await fetch('/api/admin/shops/test-database', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supabaseUrl, serviceRoleKey }),
      })
      const json = await res.json()
      setDbTestFeedback({
        ok: Boolean(json.ok),
        text: json.message || json.error || 'Test completed.',
      })
      if (json.normalizedUrl) {
        setSupabaseUrl(json.normalizedUrl)
      }
    } catch {
      setDbTestFeedback({ ok: false, text: 'Network error testing Supabase connection.' })
    } finally {
      setTestingDb(false)
    }
  }

  if (created) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader
          title="Shop Registered"
          description="The shop tenant, owner login, default pricing, and QR code are ready."
        />

        <Panel className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">{created.shop.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Shop ID: <span className="font-mono text-foreground">{created.shop.shop_code}</span>{' '}
                · Public Slug:{' '}
                <span className="font-mono text-foreground">{created.shop.slug}</span>
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
            <div className="flex flex-col items-center rounded-xl border border-border bg-background p-4">
              <QRCodeCanvas
                ref={qrRef}
                value={created.publicUrl}
                size={512}
                level="M"
                fgColor="#1f2328"
                bgColor="#ffffff"
                marginSize={2}
                style={{ width: 168, height: 168 }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={downloadQr}
                className="mt-3 w-full gap-1.5"
              >
                <Download className="size-3.5" aria-hidden="true" />
                Download QR
              </Button>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Public ordering URL</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="flex-1 rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs break-all text-foreground">
                    {created.publicUrl}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await navigator.clipboard.writeText(created.publicUrl)
                      setCopiedUrl(true)
                      window.setTimeout(() => setCopiedUrl(false), 2000)
                    }}
                    className="h-9 gap-1.5 px-3"
                  >
                    {copiedUrl ? (
                      <Check className="size-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    {copiedUrl ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>

              {created.setupActionLink ? (
                <div className="rounded-lg border border-warning/25 bg-warning-soft p-3.5">
                  <p className="text-xs font-semibold text-warning">
                    One-time Owner Password Setup Link
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-foreground">
                    Email delivery was unavailable; share this secure one-time link with the
                    shop owner so they can set their password:
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="flex-1 truncate rounded border border-border bg-card px-2.5 py-1.5 font-mono text-[11px] text-foreground">
                      {created.setupActionLink}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(created.setupActionLink!)
                        setCopiedSetup(true)
                        window.setTimeout(() => setCopiedSetup(false), 2000)
                      }}
                    >
                      {copiedSetup ? 'Copied' : 'Copy link'}
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  href={`/admin/shops/${created.shop.id}`}
                  className={cn(buttonVariants(), 'h-9 px-4')}
                >
                  Open Shop Details
                </Link>
                <Link
                  href={`/shop/${created.shop.slug}`}
                  className={cn(buttonVariants({ variant: 'outline' }), 'h-9 gap-1.5 px-4')}
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Preview Public Page
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-9 px-4"
                  onClick={() => {
                    setCreated(null)
                    setName('')
                    setOwnerName('')
                    setOwnerEmail('')
                    setOwnerPhone('')
                    setAddress('')
                    setCity('')
                    setState('')
                    setPincode('')
                    setContactNumber('')
                    setDescription('')
                    setLogoUrl('')
                    setInitialPassword('')
                    setSupabaseUrl('')
                    setPublishableKey('')
                    setServiceRoleKey('')
                  }}
                >
                  Add Another Shop
                </Button>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Add New Shop"
        description="Register a new photocopy shop, provision its owner account, and initialize its QR code and pricing."
      />

      <Panel>
        <PanelHeader
          title="Shop & Owner Registration"
          description="All required fields create an isolated tenant in Supabase."
        />
        <form onSubmit={handleSubmit} className="flex flex-col gap-6 p-4 sm:p-6">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-danger-soft px-3.5 py-2.5 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Store className="size-4 text-primary" aria-hidden="true" />
              Shop Details
            </h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="shop-name" className="text-sm font-medium text-foreground">
                  Shop Name *
                </label>
                <Input
                  id="shop-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Gupta Xerox & Print"
                  className="h-10 bg-card"
                />
                <p className="text-xs text-muted-foreground">
                  Public URL preview: <span className="font-mono">/shop/{previewSlug(name)}</span>
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="shop-contact" className="text-sm font-medium text-foreground">
                  Shop Contact Number *
                </label>
                <Input
                  id="shop-contact"
                  required
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="+91 98220 41123"
                  className="h-10 bg-card"
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="shop-address" className="text-sm font-medium text-foreground">
                  Shop Address *
                </label>
                <Input
                  id="shop-address"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Shop 4, 12 MG Road, Near City Library"
                  className="h-10 bg-card"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="shop-city" className="text-sm font-medium text-foreground">
                  City *
                </label>
                <Input
                  id="shop-city"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Pune"
                  className="h-10 bg-card"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="shop-state" className="text-sm font-medium text-foreground">
                    State *
                  </label>
                  <Input
                    id="shop-state"
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="Maharashtra"
                    className="h-10 bg-card"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="shop-pincode" className="text-sm font-medium text-foreground">
                    PIN Code *
                  </label>
                  <Input
                    id="shop-pincode"
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="411001"
                    className="h-10 bg-card"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="shop-hours" className="text-sm font-medium text-foreground">
                  Operating Hours
                </label>
                <Input
                  id="shop-hours"
                  value={operatingHours}
                  onChange={(e) => setOperatingHours(e.target.value)}
                  className="h-10 bg-card"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="shop-logo" className="text-sm font-medium text-foreground">
                  Shop Logo URL <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="shop-logo"
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-10 bg-card"
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="shop-desc" className="text-sm font-medium text-foreground">
                  Business Description{' '}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <Textarea
                  id="shop-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Fast B&W, colour, thesis binding, and legal printing."
                  className="bg-card"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <h3 className="text-sm font-semibold text-foreground">
              Shop Owner Account &amp; Security
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Account credentials are managed securely by Supabase Auth. Plaintext passwords
              are never stored.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="owner-name" className="text-sm font-medium text-foreground">
                  Owner Name *
                </label>
                <Input
                  id="owner-name"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Rajesh Gupta"
                  className="h-10 bg-card"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="owner-email" className="text-sm font-medium text-foreground">
                  Owner Email *
                </label>
                <Input
                  id="owner-email"
                  type="email"
                  autoComplete="off"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@guptaxerox.in"
                  className="h-10 bg-card"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="owner-phone" className="text-sm font-medium text-foreground">
                  Owner Mobile *
                </label>
                <Input
                  id="owner-phone"
                  type="tel"
                  required
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  placeholder="9822011223"
                  className="h-10 bg-card"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-lg border p-3.5',
                  passwordSetupMode === 'invite'
                    ? 'border-primary bg-info-soft'
                    : 'border-border bg-card',
                )}
              >
                <input
                  type="radio"
                  name="passwordSetupMode"
                  checked={passwordSetupMode === 'invite'}
                  onChange={() => setPasswordSetupMode('invite')}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    Secure invite / password setup link
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Sends an email invitation (or generates a one-time setup link if SMTP is
                    not configured).
                  </span>
                </span>
              </label>

              <label
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-lg border p-3.5',
                  passwordSetupMode === 'temporary_password'
                    ? 'border-primary bg-info-soft'
                    : 'border-border bg-card',
                )}
              >
                <input
                  type="radio"
                  name="passwordSetupMode"
                  checked={passwordSetupMode === 'temporary_password'}
                  onChange={() => setPasswordSetupMode('temporary_password')}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    Set initial account password
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Creates the Auth account immediately with an initial password (min 8
                    chars).
                  </span>
                </span>
              </label>
            </div>

            {passwordSetupMode === 'temporary_password' ? (
              <div className="mt-4 max-w-sm">
                <label
                  htmlFor="initial-password"
                  className="text-sm font-medium text-foreground"
                >
                  Initial Password *
                </label>
                <Input
                  id="initial-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={initialPassword}
                  onChange={(e) => setInitialPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="mt-1.5 h-10 bg-card"
                />
              </div>
            ) : null}
          </div>

          <div className="border-t border-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Database className="size-4 text-primary" aria-hidden="true" />
                  Dedicated Shop Supabase{' '}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Store this shop&apos;s customers, orders, and files in its own Supabase
                  project. Run the one-click Setup SQL in that Supabase first.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(SHOP_SUPABASE_SETUP_SQL)
                  setCopiedSetupSql(true)
                  window.setTimeout(() => setCopiedSetupSql(false), 2000)
                }}
                className="h-8 gap-1.5"
              >
                {copiedSetupSql ? (
                  <Check className="size-3.5 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
                {copiedSetupSql ? 'Copied Setup SQL' : 'Copy Shop Setup SQL'}
              </Button>
            </div>

            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-db-url" className="text-xs font-medium text-foreground">
                  Shop Supabase Project URL
                </label>
                <Input
                  id="new-db-url"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  placeholder="https://xxxxx.supabase.co"
                  className="h-9 bg-card font-mono text-xs"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-db-quota" className="text-xs font-medium text-foreground">
                  Storage Quota
                </label>
                <select
                  id="new-db-quota"
                  value={storageQuotaMb}
                  onChange={(e) => setStorageQuotaMb(Number(e.target.value))}
                  className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value={1024}>1 GB (Supabase Free)</option>
                  <option value={5120}>5 GB</option>
                  <option value={25600}>25 GB</option>
                  <option value={102400}>100 GB (Supabase Pro)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-db-pub" className="text-xs font-medium text-foreground">
                  Publishable / Anon Key
                </label>
                <Input
                  id="new-db-pub"
                  value={publishableKey}
                  onChange={(e) => setPublishableKey(e.target.value)}
                  placeholder="sb_publishable_... or anon key"
                  className="h-9 bg-card font-mono text-xs"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-db-sec" className="text-xs font-medium text-foreground">
                  Secret / Service Role Key
                </label>
                <Input
                  id="new-db-sec"
                  type="password"
                  autoComplete="new-password"
                  value={serviceRoleKey}
                  onChange={(e) => {
                    setServiceRoleKey(e.target.value)
                    setDbTestFeedback(null)
                  }}
                  placeholder="Encrypted server-side before saving"
                  className="h-9 bg-card font-mono text-xs"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={testingDb || !supabaseUrl.trim() || !serviceRoleKey.trim()}
                onClick={() => void handleTestDedicatedDb()}
                className="h-8 gap-1.5"
              >
                {testingDb ? 'Testing connection…' : 'Test Connection'}
              </Button>
              {dbTestFeedback ? (
                <span
                  className={cn(
                    'flex items-center gap-1.5 text-xs font-medium',
                    dbTestFeedback.ok ? 'text-success' : 'text-destructive',
                  )}
                >
                  {dbTestFeedback.ok ? (
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {dbTestFeedback.text}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button type="submit" className="h-10 px-5" disabled={submitting}>
              {submitting ? 'Creating shop & owner…' : 'Create Shop & Provision Owner'}
            </Button>
            <Link
              href="/admin/shops"
              className={cn(buttonVariants({ variant: 'outline' }), 'h-10 px-4')}
            >
              Cancel
            </Link>
          </div>
        </form>
      </Panel>
    </div>
  )
}
