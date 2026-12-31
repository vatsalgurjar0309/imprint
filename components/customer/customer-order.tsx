'use client'

import { useCallback, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Info,
  Loader2,
  LogOut,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react'
import { Logo } from '@/components/logo'
import { OrderConfirmation } from '@/components/customer/confirmation'
import { OrderSummary } from '@/components/customer/order-summary'
import { PreferencesStep } from '@/components/customer/preferences-step'
import { StepCard, type StepState } from '@/components/customer/step-card'
import { UploadStep, type UploadedFileItem } from '@/components/customer/upload-step'
import { OrderTimeline } from '@/components/order-timeline'
import { ErrorText, Panel, PanelHeader } from '@/components/section'
import { StatusBadge } from '@/components/status-badge'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  formatCurrency,
  formatDateTime,
  formatPhone,
  isValidPhone,
  normalizePhone,
} from '@/lib/format'
import { calculatePrice, parsePageRange } from '@/lib/pricing'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import type {
  FilePagePreference,
  Order,
  PreferenceDraft,
  PrintDocument,
  PrintPreferences,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const DEFAULT_DRAFT: PreferenceDraft = {
  color: 'bw',
  sides: 'single',
  paper: 'a4',
  copies: 1,
  pageSelection: 'all',
  pageRange: '',
  fileRanges: [],
  collate: false,
  staple: false,
}

const SMS_OTP_ENABLED = process.env.NEXT_PUBLIC_SMS_OTP_ENABLED === 'true'

export interface SignedInCustomer {
  id: string
  name: string
  phone: string
  phoneVerified: boolean
  presenceShopIds?: string[]
}

interface UploadedDocMeta {
  storagePath: string
  originalFilename: string
  fileSize: number
  mimeType: string
  pageCount: number
}

function requestBrowserLocation(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 },
    )
  })
}

function uploadFileWithProgress(
  signedUrl: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', signedUrl, true)
    xhr.setRequestHeader(
      'Content-Type',
      file.type || 'application/octet-stream',
    )
    xhr.setRequestHeader('cache-control', 'max-age=3600')
    xhr.setRequestHeader('x-upsert', 'false')

    let lastPct = -1
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return
      const pct = Math.min(99, Math.round((event.loaded / event.total) * 100))
      if (pct >= lastPct + 2 || pct === 99) {
        lastPct = pct
        onProgress(pct)
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100)
        resolve()
      } else {
        reject(
          new Error(
            xhr.responseText || `Upload failed (${xhr.status}) for ${file.name}`,
          ),
        )
      }
    }

    xhr.onerror = () => {
      reject(new Error(`Network error uploading ${file.name}`))
    }

    xhr.send(file)
  })
}

export function CustomerOrder({
  initialCustomer = null,
  initialShopOrders = [],
}: {
  initialCustomer?: SignedInCustomer | null
  initialShopOrders?: Order[]
}) {
  const { shop, pricing, settings } = useStore()

  // Enforce presence gate if shop requires it and session doesn't yet have presence for this shop
  const initialHasPresence =
    !settings.requirePresenceCheck ||
    Boolean(initialCustomer?.presenceShopIds?.includes(shop.id))

  const [customer, setCustomer] = useState<SignedInCustomer | null>(
    initialCustomer && initialHasPresence ? initialCustomer : null,
  )
  const [shopOrders, setShopOrders] = useState<Order[]>(initialShopOrders)
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(
    initialShopOrders.find((o) => o.status !== 'completed' && o.status !== 'rejected')
      ?.id ?? null,
  )
  const [refreshingOrders, setRefreshingOrders] = useState(false)

  // Sign-in form state
  const [loginName, setLoginName] = useState(initialCustomer?.name ?? '')
  const [loginPhone, setLoginPhone] = useState(initialCustomer?.phone ?? '')
  const [authAttempted, setAuthAttempted] = useState(false)
  const [authBusy, setAuthBusy] = useState(false)
  const [authStatusText, setAuthStatusText] = useState('')
  const [authError, setAuthError] = useState('')

  // Presence verification fallback (4-digit Counter Code)
  const [showPinInput, setShowPinInput] = useState(
    Boolean(settings.requirePresenceCheck && !settings.shopLatitude),
  )
  const [counterCode, setCounterCode] = useState('')

  // Real Supabase Phone OTP state
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpVerified, setOtpVerified] = useState(Boolean(initialCustomer?.phoneVerified))
  const [otpMessage, setOtpMessage] = useState('')

  // Multi-file order state & instant background parallel upload tracking
  const [uploadedItems, setUploadedItems] = useState<UploadedFileItem[]>([])
  const [draft, setDraft] = useState<PreferenceDraft>(DEFAULT_DRAFT)
  const [attempted, setAttempted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null)

  const draftOrderIdRef = useRef<string | null>(null)
  const uploadPromisesRef = useRef<Map<string, Promise<UploadedDocMeta>>>(new Map())

  const document: PrintDocument | null =
    uploadedItems.length > 0
      ? {
          name:
            uploadedItems.length > 1
              ? `${uploadedItems[0].doc.name} (+${uploadedItems.length - 1} more)`
              : uploadedItems[0].doc.name,
          sizeKb: uploadedItems.reduce((sum, item) => sum + item.doc.sizeKb, 0),
          pages: uploadedItems.reduce((sum, item) => sum + item.doc.pages, 0),
        }
      : null

  const multiFile = uploadedItems.length > 1

  let selectedPages = 0
  let filePageRanges: FilePagePreference[] | undefined
  let combinedPageRange = draft.pageRange

  if (document) {
    if (draft.pageSelection === 'all') {
      selectedPages = document.pages
    } else if (multiFile) {
      let validAll = true
      const perFile: FilePagePreference[] = []
      const labels: string[] = []
      for (let i = 0; i < uploadedItems.length; i += 1) {
        const fDoc = uploadedItems[i].doc
        const spec = draft.fileRanges?.[i] ?? { pageSelection: 'all' as const, pageRange: '' }
        const count =
          spec.pageSelection === 'custom'
            ? parsePageRange(fDoc.pages, spec.pageRange).length
            : fDoc.pages
        if (count <= 0) validAll = false
        perFile.push({
          name: fDoc.name,
          pageSelection: spec.pageSelection,
          pageRange: spec.pageSelection === 'custom' ? spec.pageRange : '',
          selectedPages: count,
        })
        labels.push(
          `${fDoc.name}: ${spec.pageSelection === 'custom' ? spec.pageRange || '?' : `All (${fDoc.pages})`}`,
        )
      }
      selectedPages = validAll ? perFile.reduce((s, p) => s + p.selectedPages, 0) : 0
      filePageRanges = perFile
      combinedPageRange = labels.join(' | ').slice(0, 240)
    } else {
      selectedPages = parsePageRange(document.pages, draft.pageRange).length
    }
  }

  const preferences: PrintPreferences = {
    ...draft,
    pageRange: combinedPageRange,
    selectedPages,
    ...(filePageRanges ? { filePageRanges } : {}),
    collate: draft.collate && draft.copies > 1,
    staple: draft.staple && settings.stapleSupported,
  }

  const breakdown =
    document && selectedPages > 0
      ? calculatePrice(
          {
            pages: selectedPages,
            copies: draft.copies,
            color: draft.color,
            sides: draft.sides,
            paper: draft.paper,
            staple: preferences.staple,
          },
          pricing,
          { stapleSupported: settings.stapleSupported },
        )
      : null

  const rangeInvalid =
    !!document && draft.pageSelection === 'custom' && selectedPages === 0
  const hasDocReady = uploadedItems.length > 0

  const currentStep = !hasDocReady ? 1 : rangeInvalid ? 2 : 4

  function stateFor(step: number): StepState {
    if (step < currentStep) return 'complete'
    if (step === currentStep) return 'current'
    return 'upcoming'
  }

  function patchDraft(patch: Partial<PreferenceDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }

  const startBackgroundUploads = useCallback(
    async (itemsToUpload: UploadedFileItem[]) => {
      if (!customer || itemsToUpload.length === 0) return

      const idsToMark = new Set(itemsToUpload.map((i) => i.id))
      setUploadedItems((prev) =>
        prev.map((item) =>
          idsToMark.has(item.id)
            ? {
                ...item,
                uploadStatus: 'uploading',
                uploadProgress: 0,
                uploadError: undefined,
              }
            : item,
        ),
      )

      try {
        const prepareRes = await fetch('/api/orders/prepare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: draftOrderIdRef.current ?? undefined,
            shopId: shop.id,
            shopSlug: shop.slug,
            files: itemsToUpload.map((i) => ({
              name: i.file.name,
              size: i.file.size,
            })),
          }),
        })
        const prepareJson = await prepareRes.json()
        if (!prepareRes.ok) {
          throw new Error(prepareJson.error || 'Could not prepare upload.')
        }

        if (!draftOrderIdRef.current && prepareJson.orderId) {
          draftOrderIdRef.current = prepareJson.orderId as string
        }

        const targets = prepareJson.uploadTargets as {
          name: string
          storagePath: string
          signedUrl: string
          token: string
        }[]

        // Upload ALL files in parallel straight to Supabase Storage
        await Promise.all(
          itemsToUpload.map((item, idx) => {
            const target = targets[idx]
            const promise = (async (): Promise<UploadedDocMeta> => {
              if (!target?.signedUrl) {
                throw new Error(`Missing upload URL for ${item.file.name}`)
              }
              await uploadFileWithProgress(target.signedUrl, item.file, (pct) => {
                setUploadedItems((prev) =>
                  prev.map((x) =>
                    x.id === item.id ? { ...x, uploadProgress: pct } : x,
                  ),
                )
              })
              setUploadedItems((prev) =>
                prev.map((x) =>
                  x.id === item.id
                    ? { ...x, uploadStatus: 'ready', uploadProgress: 100 }
                    : x,
                ),
              )
              return {
                storagePath: target.storagePath,
                originalFilename: item.file.name,
                fileSize: item.file.size,
                mimeType: item.file.type || 'application/octet-stream',
                pageCount: item.doc.pages,
              }
            })().catch((err) => {
              const msg = err instanceof Error ? err.message : 'Upload failed.'
              setUploadedItems((prev) =>
                prev.map((x) =>
                  x.id === item.id
                    ? { ...x, uploadStatus: 'error', uploadError: msg }
                    : x,
                ),
              )
              uploadPromisesRef.current.delete(item.id)
              throw err
            })

            uploadPromisesRef.current.set(item.id, promise)
            return promise
          }),
        )
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.'
        setUploadedItems((prev) =>
          prev.map((item) =>
            idsToMark.has(item.id) && item.uploadStatus !== 'ready'
              ? { ...item, uploadStatus: 'error', uploadError: msg }
              : item,
          ),
        )
      }
    },
    [customer, shop.id, shop.slug],
  )

  function handleDocumentsChange(nextItems: UploadedFileItem[]) {
    const nextIds = new Set(nextItems.map((i) => i.id))
    for (const key of Array.from(uploadPromisesRef.current.keys())) {
      if (!nextIds.has(key)) uploadPromisesRef.current.delete(key)
    }
    if (nextItems.length === 0) {
      draftOrderIdRef.current = null
    }
    setUploadedItems(nextItems)
    setSubmitError('')
    setDraft((current) => ({
      ...current,
      pageSelection: 'all',
      pageRange: '',
      fileRanges: nextItems.map(() => ({ pageSelection: 'all', pageRange: '' })),
      collate: nextItems.length > 0 ? current.collate : false,
      staple: nextItems.length > 0 ? current.staple : false,
    }))
  }

  function handleFilesAdded(added: UploadedFileItem[]) {
    void startBackgroundUploads(added)
  }

  async function handleSendOtp() {
    setAuthError('')
    setOtpMessage('')
    const digits = normalizePhone(loginPhone)
    if (digits.length !== 10) {
      setAuthError('Enter a valid 10-digit mobile number (with or without +91).')
      return
    }
    setAuthBusy(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error } = await supabase.auth.signInWithOtp({
        phone: `+91${digits}`,
      })
      if (error) {
        setAuthError(error.message)
      } else {
        setOtpSent(true)
        setOtpMessage(`OTP sent via SMS to +91 ${digits}`)
      }
    } catch {
      setAuthError('Unable to send OTP right now.')
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleVerifyOtp() {
    setAuthError('')
    setOtpMessage('')
    const digits = normalizePhone(loginPhone)
    if (digits.length !== 10 || otpCode.trim().length < 4) {
      setAuthError('Enter the OTP sent to your phone.')
      return
    }
    setAuthBusy(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error } = await supabase.auth.verifyOtp({
        phone: `+91${digits}`,
        token: otpCode.trim(),
        type: 'sms',
      })
      if (error) {
        setAuthError(error.message)
      } else {
        setOtpVerified(true)
        setOtpMessage('Mobile number verified.')
      }
    } catch {
      setAuthError('OTP verification failed. Try again.')
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleCustomerSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthAttempted(true)
    setAuthError('')
    setAuthStatusText('')

    const cleanName = loginName.trim()
    const cleanPhone = normalizePhone(loginPhone)
    if (cleanName.length < 2 || cleanPhone.length !== 10) {
      return
    }
    if (SMS_OTP_ENABLED && !otpVerified) {
      setAuthError('Please verify your mobile number via SMS OTP before continuing.')
      return
    }

    setAuthBusy(true)
    try {
      let gpsCoords: { lat: number; lng: number } | null = null
      const cleanPin = counterCode.trim()

      // Hybrid GPS-first -> 4-digit Counter Code fallback when enabled by shop
      if (
        settings.requirePresenceCheck &&
        !cleanPin &&
        settings.shopLatitude != null &&
        settings.shopLongitude != null
      ) {
        setAuthStatusText('Checking shop location…')
        gpsCoords = await requestBrowserLocation()
        setAuthStatusText('')
        if (!gpsCoords) {
          setShowPinInput(true)
          setAuthError(
            "GPS location unavailable or blocked. Enter Today's 4-digit Counter Code displayed at the shop.",
          )
          return
        }
      }

      const res = await fetch('/api/customer/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          phone: cleanPhone,
          shopId: shop.id,
          ...(gpsCoords ? { gps: gpsCoords } : {}),
          ...(cleanPin ? { counterCode: cleanPin } : {}),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        if (json.presenceRequired) {
          setShowPinInput(true)
        }
        setAuthError(json.error || 'Could not sign in.')
        return
      }
      setCustomer(json.customer)
      const fetchedOrders = (json.orders ?? []) as Order[]
      setShopOrders(fetchedOrders)
      setExpandedOrderId(
        fetchedOrders.find((o) => o.status !== 'completed' && o.status !== 'rejected')
          ?.id ?? null,
      )
    } catch {
      setAuthError('Network error while signing in. Please try again.')
    } finally {
      setAuthBusy(false)
      setAuthStatusText('')
    }
  }

  async function handleCustomerLogout() {
    await fetch('/api/customer/logout', { method: 'POST' })
    setCustomer(null)
    setShopOrders([])
    setSubmittedOrder(null)
    setUploadedItems([])
    draftOrderIdRef.current = null
    uploadPromisesRef.current.clear()
    setLoginName('')
    setLoginPhone('')
    setCounterCode('')
    setOtpSent(false)
    setOtpCode('')
    setOtpVerified(false)
    setAuthAttempted(false)
    setAuthError('')
    setOtpMessage('')
  }

  async function handleRefreshShopOrders() {
    setRefreshingOrders(true)
    try {
      const res = await fetch(
        `/api/customer/session?shopId=${encodeURIComponent(shop.id)}`,
        { cache: 'no-store' },
      )
      if (res.ok) {
        const json = await res.json()
        if (json.authenticated) {
          setShopOrders(json.orders ?? [])
        }
      }
    } finally {
      setRefreshingOrders(false)
    }
  }

  async function handleSubmit() {
    setAttempted(true)
    setSubmitError('')

    if (!customer || !document || !hasDocReady || !breakdown || rangeInvalid || !settings.acceptingOrders) {
      return
    }

    setSubmitting(true)
    try {
      // Trigger parallel uploads for any files that haven't started or errored earlier
      const pendingItems = uploadedItems.filter(
        (item) => !uploadPromisesRef.current.has(item.id),
      )
      if (pendingItems.length > 0) {
        await startBackgroundUploads(pendingItems)
      }

      // Await all parallel upload promises (already done in background for most orders!)
      const uploadedDocs = await Promise.all(
        uploadedItems.map((item) => {
          const p = uploadPromisesRef.current.get(item.id)
          if (!p) {
            throw new Error(`Upload did not complete for ${item.file.name}. Please try again.`)
          }
          return p
        }),
      )

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: draftOrderIdRef.current,
          shopId: shop.id,
          shopSlug: shop.slug,
          customerName: customer.name,
          customerPhone: customer.phone,
          preferences,
          uploadedDocs,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setSubmitError(json.error || 'Could not submit your order. Please try again.')
        return
      }

      const created = json.order as Order
      setSubmittedOrder(created)
      setShopOrders((prev) => [created, ...prev])
      setExpandedOrderId(created.id)
      draftOrderIdRef.current = null
      uploadPromisesRef.current.clear()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Network error while uploading your document. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  function handleNewOrder() {
    setSubmittedOrder(null)
    setUploadedItems([])
    draftOrderIdRef.current = null
    uploadPromisesRef.current.clear()
    setDraft(DEFAULT_DRAFT)
    setAttempted(false)
    setSubmitError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const nameError = authAttempted && loginName.trim().length < 2
  const phoneError = authAttempted && !isValidPhone(loginPhone)

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />

          <div className="flex items-center gap-3 sm:gap-5">
            <Link
              href="/track"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:text-sm"
            >
              <Search className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Track an order</span>
              <span className="sm:hidden">Track</span>
            </Link>
            <Link
              href={`/account?shop=${shop.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:text-sm"
            >
              <User className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">My account</span>
              <span className="sm:hidden">Account</span>
            </Link>
            <span
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium',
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
              {settings.acceptingOrders ? 'Open · Accepting orders' : 'Closed'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(20,28,43,0.04)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Store className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-semibold text-foreground">{shop.name}</p>
              <p className="mt-0.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {shop.address}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5" aria-hidden="true" />
                {shop.hours}
              </p>
            </div>
          </div>

          {customer ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2 sm:justify-end">
              <div className="min-w-0 text-left sm:text-right">
                <p className="truncate text-xs font-semibold text-foreground">
                  {customer.name}
                </p>
                <p className="tabular text-[11px] text-muted-foreground">
                  +91 {formatPhone(customer.phone)}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCustomerLogout}
                className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                Switch
              </Button>
            </div>
          ) : null}
        </div>

        {/* Gate: Customer enters Name + Mobile Number FIRST */}
        {!customer ? (
          <Panel className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                <User className="size-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                  Enter your details to continue
                </h1>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Sign in with your name and mobile number to place a printing order or
                  view your previous orders at {shop.name}.
                </p>
              </div>
            </div>

            <form onSubmit={handleCustomerSignIn} className="mt-5 flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="signin-name"
                    className="text-sm font-medium text-foreground"
                  >
                    Your name
                  </label>
                  <Input
                    id="signin-name"
                    value={loginName}
                    onChange={(e) => setLoginName(e.target.value)}
                    placeholder="e.g. Rohan Sharma"
                    autoComplete="name"
                    aria-invalid={nameError}
                    className="h-10 bg-card"
                  />
                  {nameError ? <ErrorText>Please enter your full name.</ErrorText> : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="signin-phone"
                    className="text-sm font-medium text-foreground"
                  >
                    Mobile number
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="signin-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      disabled={otpVerified}
                      value={loginPhone}
                      onChange={(e) => {
                        setLoginPhone(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 16))
                        setOtpSent(false)
                        setOtpVerified(false)
                      }}
                      placeholder="10-digit number or +91 9876543210"
                      aria-invalid={phoneError}
                      className="h-10 bg-card"
                    />
                    {SMS_OTP_ENABLED && !otpVerified ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={authBusy || !isValidPhone(loginPhone)}
                        onClick={handleSendOtp}
                        className="h-10 shrink-0 px-3"
                      >
                        {authBusy ? 'Sending…' : otpSent ? 'Resend' : 'Send OTP'}
                      </Button>
                    ) : null}
                  </div>
                  {phoneError ? (
                    <ErrorText>
                      Enter a valid 10-digit mobile number (with or without +91).
                    </ErrorText>
                  ) : null}
                </div>
              </div>

              {settings.requirePresenceCheck && showPinInput ? (
                <div className="rounded-lg border border-primary/25 bg-info-soft/70 p-3.5">
                  <label
                    htmlFor="counter-code"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Today&apos;s 4-digit Counter Code
                  </label>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Ask at the counter or check the small card near the QR stand.
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      id="counter-code"
                      inputMode="numeric"
                      maxLength={4}
                      value={counterCode}
                      onChange={(e) =>
                        setCounterCode(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="4-digit code"
                      className="h-9 max-w-[160px] bg-card font-mono text-sm tracking-widest"
                    />
                  </div>
                </div>
              ) : null}

              {SMS_OTP_ENABLED && otpSent && !otpVerified ? (
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3.5 sm:flex-row sm:items-center">
                  <Input
                    value={otpCode}
                    inputMode="numeric"
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit SMS OTP"
                    className="h-9 max-w-[200px] bg-card font-mono"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={authBusy || otpCode.length < 4}
                    onClick={handleVerifyOtp}
                    className="h-9 px-4"
                  >
                    {authBusy ? 'Verifying…' : 'Verify OTP'}
                  </Button>
                </div>
              ) : null}

              {otpVerified ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Mobile number verified via SMS OTP
                </p>
              ) : null}
              {otpMessage && !otpVerified ? (
                <p className="text-xs text-primary">{otpMessage}</p>
              ) : null}
              {authError ? <ErrorText>{authError}</ErrorText> : null}

              <Button type="submit" className="h-11 w-full gap-2 text-sm font-semibold" disabled={authBusy}>
                {authBusy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    {authStatusText || 'Signing in…'}
                  </>
                ) : (
                  <>
                    Continue to {shop.name}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </>
                )}
              </Button>

              <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                {settings.requirePresenceCheck
                  ? 'This shop verifies you are at or near the shop (via location or the 4-digit Counter Code) to prevent fake orders.'
                  : 'Your session is scoped securely so you can track your active prints and view your past orders at this shop.'}
              </p>
            </form>
          </Panel>
        ) : (
          <>
            {/* Shop-scoped active & previous orders for this signed-in customer */}
            {shopOrders.length > 0 ? (
              <Panel className="mb-6">
                <PanelHeader
                  title={`Your Orders at ${shop.name}`}
                  description="Track your current and previous orders at this shop."
                  actions={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={refreshingOrders}
                      onClick={handleRefreshShopOrders}
                      className="h-8 gap-1.5 px-2.5"
                    >
                      <RefreshCw
                        className={cn('size-3.5', refreshingOrders && 'animate-spin')}
                        aria-hidden="true"
                      />
                      Refresh
                    </Button>
                  }
                />
                <ul className="divide-y divide-border">
                  {shopOrders.slice(0, 5).map((ord) => {
                    const expanded = expandedOrderId === ord.id
                    return (
                      <li key={ord.id} className="px-4 py-3.5 sm:px-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FileText
                              className="size-4 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {ord.id}
                            </span>
                            <span className="truncate text-sm font-medium text-foreground">
                              {ord.document.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="tabular text-xs font-semibold text-foreground">
                              {formatCurrency(ord.amount)}
                            </span>
                            <StatusBadge status={ord.status} />
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOrderId(expanded ? null : ord.id)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
                            >
                              {expanded ? 'Hide' : 'Track'}
                              {expanded ? (
                                <ChevronUp className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="size-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Placed {formatDateTime(ord.createdAt)} · {ord.preferences.copies}{' '}
                          {ord.preferences.copies === 1 ? 'copy' : 'copies'} ·{' '}
                          {ord.preferences.selectedPages} pages
                        </p>
                        {expanded ? (
                          <div className="mt-3 border-t border-border pt-3">
                            <OrderTimeline order={ord} />
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              </Panel>
            ) : null}

            {submittedOrder ? (
              <OrderConfirmation order={submittedOrder} onNewOrder={handleNewOrder} />
            ) : (
              <>
                <div className="mb-5 text-center sm:text-left">
                  <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
                    Place Your Printing Order
                  </h1>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Upload your document, choose how you want it printed, and submit.
                  </p>
                </div>

                <ol
                  aria-label="Order steps"
                  className="mb-5 grid grid-cols-4 gap-1.5 rounded-xl border border-border bg-card p-3 shadow-[0_1px_2px_rgba(20,28,43,0.04)]"
                >
                  {[
                    { num: 1, label: 'Upload' },
                    { num: 2, label: 'Options' },
                    { num: 3, label: 'Summary' },
                    { num: 4, label: 'Submit' },
                  ].map((s) => {
                    const st = stateFor(s.num)
                    return (
                      <li key={s.num} className="flex flex-col items-center gap-1.5 text-center">
                        <span
                          className={cn(
                            'flex size-6 items-center justify-center rounded-full text-xs font-semibold',
                            st === 'complete' && 'bg-success text-success-foreground',
                            st === 'current' && 'bg-primary text-primary-foreground',
                            st === 'upcoming' && 'bg-muted text-muted-foreground',
                          )}
                        >
                          {st === 'complete' ? <Check className="size-3.5" /> : s.num}
                        </span>
                        <span
                          className={cn(
                            'text-[11px] font-medium',
                            st === 'upcoming' ? 'text-muted-foreground' : 'text-foreground',
                          )}
                        >
                          {s.label}
                        </span>
                      </li>
                    )
                  })}
                </ol>

                {!settings.acceptingOrders ? (
                  <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <p className="leading-relaxed">
                      This shop is not accepting new orders right now.
                    </p>
                  </div>
                ) : null}

                <div className="flex flex-col gap-4 sm:gap-5">
                  <StepCard
                    step={1}
                    title="Upload Documents"
                    description="Add one or more documents you want to print."
                    state={stateFor(1)}
                  >
                    <UploadStep
                      items={uploadedItems}
                      maxFileSizeMb={settings.maxFileSizeMb}
                      maxFilesPerOrder={settings.maxFilesPerOrder}
                      onChange={handleDocumentsChange}
                      onFilesAdded={handleFilesAdded}
                    />
                  </StepCard>

                  <StepCard
                    step={2}
                    title="Printing Preferences"
                    description="Tell us how you want it printed. Prices update as you choose."
                    state={stateFor(2)}
                  >
                    <PreferencesStep
                      preferences={draft}
                      onChange={patchDraft}
                      document={document}
                      documents={uploadedItems.map((i) => i.doc)}
                      pricing={pricing}
                      settings={settings}
                    />
                  </StepCard>

                  <StepCard
                    step={3}
                    title="Order Summary"
                    description="Check the details and your estimated price."
                    state={stateFor(3)}
                  >
                    <OrderSummary
                      document={document}
                      documents={uploadedItems.map((i) => i.doc)}
                      preferences={preferences}
                      breakdown={breakdown}
                      pricing={pricing}
                    />
                  </StepCard>

                  <StepCard
                    step={4}
                    title="Submit Order"
                    description={`Submitting as ${customer.name} (+91 ${formatPhone(customer.phone)}).`}
                    state={stateFor(4)}
                  >
                    <Button
                      type="button"
                      className="h-12 w-full gap-2 text-[15px] font-semibold"
                      disabled={!settings.acceptingOrders || submitting}
                      onClick={handleSubmit}
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="size-4.5 animate-spin" aria-hidden="true" />
                          Finishing &amp; submitting…
                        </>
                      ) : (
                        <>
                          <Printer className="size-4.5" aria-hidden="true" />
                          Submit Printing Order
                        </>
                      )}
                    </Button>

                    <div className="mt-3">
                      {submitError ? (
                        <ErrorText>{submitError}</ErrorText>
                      ) : !settings.acceptingOrders ? (
                        <ErrorText>Ordering is disabled while the shop is closed.</ErrorText>
                      ) : attempted && (!document || !hasDocReady || !breakdown || rangeInvalid) ? (
                        <ErrorText>
                          Please upload a document file and check your page selection
                          before submitting.
                        </ErrorText>
                      ) : (
                        <p className="text-center text-xs leading-relaxed text-muted-foreground">
                          You&apos;ll receive an order ID to track your print status. Pay at
                          the counter when you collect your prints.
                        </p>
                      )}
                    </div>
                  </StepCard>
                </div>
              </>
            )}
          </>
        )}

        <p className="mt-8 text-center text-xs text-muted-foreground">
          <Link href="/" className="transition-colors hover:text-foreground">
            Powered by imprint
          </Link>
        </p>
      </main>
    </div>
  )
}
