'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Check,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  Printer,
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
import { UploadStep } from '@/components/customer/upload-step'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ErrorText } from '@/components/section'
import { isValidPhone, normalizePhone } from '@/lib/format'
import { calculatePrice, parsePageRange } from '@/lib/pricing'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import type {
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
  collate: false,
  staple: false,
}

const SMS_OTP_ENABLED = process.env.NEXT_PUBLIC_SMS_OTP_ENABLED === 'true'

export function CustomerOrder({ prefillDocId }: { prefillDocId?: string }) {
  const { shop, pricing, settings, vault } = useStore()

  const prefilledVaultDoc = prefillDocId
    ? vault.find((item) => item.id === prefillDocId)
    : undefined

  const [document, setDocument] = useState<PrintDocument | null>(() =>
    prefilledVaultDoc
      ? {
          name: prefilledVaultDoc.name,
          sizeKb: prefilledVaultDoc.sizeKb,
          pages: prefilledVaultDoc.pages,
        }
      : null,
  )
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [sourceLabel, setSourceLabel] = useState<string | null>(
    prefilledVaultDoc ? 'Loaded from your Document Vault' : null,
  )
  const [draft, setDraft] = useState<PreferenceDraft>(DEFAULT_DRAFT)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null)

  // Real Supabase Phone OTP state (active when SMS_OTP_ENABLED is true)
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpVerified, setOtpVerified] = useState(false)
  const [otpBusy, setOtpBusy] = useState(false)
  const [otpMessage, setOtpMessage] = useState('')
  const [otpError, setOtpError] = useState('')

  const selectedPages = document
    ? draft.pageSelection === 'all'
      ? document.pages
      : parsePageRange(document.pages, draft.pageRange).length
    : 0

  const preferences: PrintPreferences = {
    ...draft,
    selectedPages,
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
  const nameError = attempted && name.trim().length < 2
  const phoneError = attempted && !isValidPhone(phone)

  const step1Done = !!document && !!uploadedFile
  const step4Done =
    name.trim().length >= 2 &&
    isValidPhone(phone) &&
    (!SMS_OTP_ENABLED || otpVerified)
  const currentStep = !step1Done ? 1 : !step4Done ? 4 : 5

  function stateFor(step: number): StepState {
    if (step < currentStep) return 'complete'
    if (step === currentStep) return 'current'
    return 'upcoming'
  }

  function patchDraft(patch: Partial<PreferenceDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }

  function handleDocumentChange(next: PrintDocument | null, file: File | null) {
    setDocument(next)
    setUploadedFile(file)
    setSourceLabel(null)
    setSubmitError('')
    setDraft((current) => ({
      ...current,
      pageSelection: 'all',
      pageRange: '',
      collate: next ? current.collate : false,
      staple: next ? current.staple : false,
    }))
  }

  async function handleSendOtp() {
    setOtpError('')
    setOtpMessage('')
    const digits = normalizePhone(phone)
    if (digits.length !== 10) {
      setOtpError('Enter a valid 10-digit mobile number first.')
      return
    }
    setOtpBusy(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error } = await supabase.auth.signInWithOtp({
        phone: `+91${digits}`,
      })
      if (error) {
        setOtpError(error.message)
      } else {
        setOtpSent(true)
        setOtpMessage('OTP sent via SMS to +91 ' + digits)
      }
    } catch {
      setOtpError('Unable to send OTP right now.')
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleVerifyOtp() {
    setOtpError('')
    setOtpMessage('')
    const digits = normalizePhone(phone)
    if (digits.length !== 10 || otpCode.trim().length < 4) {
      setOtpError('Enter the OTP sent to your phone.')
      return
    }
    setOtpBusy(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error } = await supabase.auth.verifyOtp({
        phone: `+91${digits}`,
        token: otpCode.trim(),
        type: 'sms',
      })
      if (error) {
        setOtpError(error.message)
      } else {
        setOtpVerified(true)
        setOtpMessage('Mobile number verified.')
      }
    } catch {
      setOtpError('OTP verification failed. Try again.')
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleSubmit() {
    setAttempted(true)
    setSubmitError('')

    if (!document || !uploadedFile || !breakdown || rangeInvalid || !settings.acceptingOrders) {
      return
    }
    if (name.trim().length < 2 || !isValidPhone(phone)) return
    if (SMS_OTP_ENABLED && !otpVerified) {
      setSubmitError('Please verify your mobile number via OTP before submitting.')
      return
    }

    setSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('file', uploadedFile)
      formData.append('shopId', shop.id)
      formData.append('shopSlug', shop.slug)
      formData.append('customerName', name.trim())
      formData.append('customerPhone', normalizePhone(phone))
      formData.append('pageCount', String(document.pages))
      formData.append('preferences', JSON.stringify(preferences))

      const res = await fetch('/api/orders', {
        method: 'POST',
        body: formData,
      })
      const json = await res.json()
      if (!res.ok) {
        setSubmitError(json.error || 'Could not submit your order. Please try again.')
        return
      }

      setSubmittedOrder(json.order as Order)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setSubmitError('Network error while uploading your document. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleNewOrder() {
    setSubmittedOrder(null)
    setDocument(null)
    setUploadedFile(null)
    setSourceLabel(null)
    setDraft(DEFAULT_DRAFT)
    setAttempted(false)
    setSubmitError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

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
              href="/account"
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
        </div>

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
              className="mb-5 grid grid-cols-5 gap-1.5 rounded-xl border border-border bg-card p-3 shadow-[0_1px_2px_rgba(20,28,43,0.04)]"
            >
              {[
                { num: 1, label: 'Upload' },
                { num: 2, label: 'Options' },
                { num: 3, label: 'Summary' },
                { num: 4, label: 'Details' },
                { num: 5, label: 'Submit' },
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
                description="Add the document you want to print."
                state={stateFor(1)}
              >
                <UploadStep
                  document={document}
                  file={uploadedFile}
                  sourceLabel={sourceLabel}
                  onChange={handleDocumentChange}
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
                  preferences={preferences}
                  breakdown={breakdown}
                  pricing={pricing}
                />
              </StepCard>

              <StepCard
                step={4}
                title="Customer Details"
                description="We only need your name and mobile number."
                state={stateFor(4)}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="customer-name"
                      className="text-sm font-medium text-foreground"
                    >
                      Your name
                    </label>
                    <Input
                      id="customer-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="e.g. Aarav Mehta"
                      autoComplete="name"
                      aria-invalid={nameError}
                      aria-describedby={nameError ? 'customer-name-error' : undefined}
                      className="h-10 bg-card"
                    />
                    {nameError ? (
                      <div id="customer-name-error">
                        <ErrorText>Please enter your name.</ErrorText>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="customer-phone"
                      className="text-sm font-medium text-foreground"
                    >
                      Mobile number
                    </label>
                    <div className="flex gap-2">
                      <Input
                        id="customer-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        value={phone}
                        disabled={otpVerified}
                        onChange={(event) => {
                          setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))
                          setOtpSent(false)
                          setOtpVerified(false)
                        }}
                        placeholder="10-digit mobile number"
                        aria-invalid={phoneError}
                        aria-describedby={
                          phoneError ? 'customer-phone-error' : 'customer-phone-help'
                        }
                        className="h-10 bg-card"
                      />
                      {SMS_OTP_ENABLED && !otpVerified ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={otpBusy || normalizePhone(phone).length !== 10}
                          onClick={handleSendOtp}
                          className="h-10 shrink-0 px-3"
                        >
                          {otpBusy ? 'Sending…' : otpSent ? 'Resend' : 'Send OTP'}
                        </Button>
                      ) : null}
                    </div>
                    {phoneError ? (
                      <div id="customer-phone-error">
                        <ErrorText>Enter a valid 10-digit mobile number.</ErrorText>
                      </div>
                    ) : (
                      <p
                        id="customer-phone-help"
                        className="text-xs leading-relaxed text-muted-foreground"
                      >
                        Used to hand over your prints and to track your order.
                      </p>
                    )}
                  </div>
                </div>

                {SMS_OTP_ENABLED && otpSent && !otpVerified ? (
                  <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3.5 sm:flex-row sm:items-center">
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
                      disabled={otpBusy || otpCode.length < 4}
                      onClick={handleVerifyOtp}
                      className="h-9 px-4"
                    >
                      {otpBusy ? 'Verifying…' : 'Verify OTP'}
                    </Button>
                  </div>
                ) : null}

                {otpVerified ? (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-success">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    Mobile number verified via SMS OTP
                  </p>
                ) : null}

                {otpMessage && !otpVerified ? (
                  <p className="mt-2 text-xs text-primary">{otpMessage}</p>
                ) : null}
                {otpError ? (
                  <div className="mt-2">
                    <ErrorText>{otpError}</ErrorText>
                  </div>
                ) : null}

                <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  {SMS_OTP_ENABLED
                    ? 'Mobile OTP verification is enabled for secure order tracking.'
                    : 'Your document is stored privately for this shop only and deleted automatically per the shop retention policy.'}
                </p>
              </StepCard>

              <StepCard
                step={5}
                title="Submit Order"
                description="Send your printing order directly to the shop."
                state={stateFor(5)}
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
                      Uploading document &amp; submitting…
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
                  ) : attempted && (!document || !uploadedFile || !breakdown || rangeInvalid) ? (
                    <ErrorText>
                      Please upload a document file and check your page selection before
                      submitting.
                    </ErrorText>
                  ) : attempted && !step4Done ? (
                    <ErrorText>
                      Please add your name and a valid 10-digit mobile number above.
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

            <p className="mt-8 text-center text-xs text-muted-foreground">
              <Link href="/" className="transition-colors hover:text-foreground">
                Powered by imprint
              </Link>
            </p>
          </>
        )}
      </main>
    </div>
  )
}
