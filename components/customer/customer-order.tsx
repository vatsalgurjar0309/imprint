'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, Clock, Info, MapPin, Printer, Search, Store, User } from 'lucide-react'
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

export function CustomerOrder({ prefillDocId }: { prefillDocId?: string }) {
  const { shop, pricing, settings, vault, customer, placeOrder } = useStore()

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
  const [sourceLabel, setSourceLabel] = useState<string | null>(
    prefilledVaultDoc ? 'Loaded from your Document Vault' : null,
  )
  const [draft, setDraft] = useState<PreferenceDraft>(DEFAULT_DRAFT)
  const [name, setName] = useState(customer.name)
  const [phone, setPhone] = useState(customer.phone)
  const [attempted, setAttempted] = useState(false)
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null)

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

  const step1Done = !!document
  const step4Done = name.trim().length >= 2 && isValidPhone(phone)
  const currentStep = !step1Done ? 1 : !step4Done ? 4 : 5

  function stateFor(step: number): StepState {
    if (step < currentStep) return 'complete'
    if (step === currentStep) return 'current'
    return 'upcoming'
  }

  function patchDraft(patch: Partial<PreferenceDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }

  function handleDocumentChange(next: PrintDocument | null) {
    setDocument(next)
    setSourceLabel(null)
    setDraft((current) => ({
      ...current,
      pageSelection: 'all',
      pageRange: '',
      collate: next ? current.collate : false,
      staple: next ? current.staple : false,
    }))
  }

  function handleSubmit() {
    setAttempted(true)
    if (!document || !breakdown || rangeInvalid || !settings.acceptingOrders) return
    if (name.trim().length < 2 || !isValidPhone(phone)) return

    const order = placeOrder({
      customerName: name.trim(),
      customerPhone: normalizePhone(phone),
      document,
      preferences,
    })
    setSubmittedOrder(order)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleNewOrder() {
    setSubmittedOrder(null)
    setDocument(null)
    setSourceLabel(null)
    setDraft(DEFAULT_DRAFT)
    setAttempted(false)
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

            {/* Compact horizontal step indicator */}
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
                  This shop is not accepting new orders right now. You can still explore
                  the page, but orders are disabled.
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
                    <Input
                      id="customer-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      value={phone}
                      onChange={(event) =>
                        setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile number"
                      aria-invalid={phoneError}
                      aria-describedby={
                        phoneError ? 'customer-phone-error' : 'customer-phone-help'
                      }
                      className="h-10 bg-card"
                    />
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
                <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  No account is created. We ask for the minimum needed to identify your
                  order at the counter.
                </p>
              </StepCard>

              <StepCard
                step={5}
                title="Submit Order"
                description="Send your printing order to the shop."
                state={stateFor(5)}
              >
                <Button
                  type="button"
                  className="h-12 w-full gap-2 text-[15px] font-semibold"
                  disabled={!settings.acceptingOrders}
                  onClick={handleSubmit}
                >
                  <Printer className="size-4.5" aria-hidden="true" />
                  Submit Printing Order
                </Button>

                <div className="mt-3">
                  {!settings.acceptingOrders ? (
                    <ErrorText>Ordering is disabled while the shop is closed.</ErrorText>
                  ) : attempted && (!document || !breakdown || rangeInvalid) ? (
                    <ErrorText>
                      Please upload a document and check your page selection before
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
