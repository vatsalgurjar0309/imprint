'use client'

import { useState } from 'react'
import { Check, CheckCircle2 } from 'lucide-react'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ErrorText, PageHeader, Panel, PanelHeader } from '@/components/section'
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
      'Shop-accessible documents are deleted as soon as an order is marked completed.',
  },
  {
    value: 1,
    title: '1 day after order completion',
    description: 'Documents stay available for one day after the order is completed.',
  },
  {
    value: 3,
    title: '3 days after order completion',
    description: 'Documents stay available for three days after the order is completed.',
  },
  {
    value: 5,
    title: '5 days after order completion',
    description: 'Documents stay available for five days after the order is completed.',
  },
  {
    value: 7,
    title: '7 days after order completion (default)',
    description: 'Documents stay available for seven days after the order is completed.',
  },
]

const PRIVACY_EXPLANATIONS = [
  'Shopkeepers receive temporary access to customer documents — only for as long as needed to complete the order.',
  'Customer Vault documents are stored separately and are never visible to the shop.',
  'Shop-accessible documents are automatically deleted according to the retention policy above.',
  'Customer documents are not permanently retained in the shop’s dashboard.',
  'Saving a document to a customer’s vault is always the customer’s own choice — submitting an order never adds a document to a vault automatically.',
]

function retentionSentence(days: RetentionDays): string {
  if (days === 0) {
    return 'Shop-accessible documents are deleted immediately when an order is completed.'
  }
  return `Shop-accessible documents are deleted ${days} ${days === 1 ? 'day' : 'days'} after an order is completed.`
}

export function ShopSettings() {
  const { shop, settings, updateSettings, updateShop } = useStore()

  const [name, setName] = useState(shop.name)
  const [phone, setPhone] = useState(shop.phone)
  const [address, setAddress] = useState(shop.address)
  const [hours, setHours] = useState(shop.hours)
  const [profileAttempted, setProfileAttempted] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [retentionSaved, setRetentionSaved] = useState(false)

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

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Manage your shop details, what customers can order, and how long documents are kept after an order is completed."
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
          title="Privacy & document retention"
          description="Decide how long shop-accessible customer documents are kept after an order is completed."
        />
        <div className="flex flex-col gap-5 p-4 sm:p-5">
          <fieldset>
            <legend className="text-sm font-semibold text-foreground">
              Retention period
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
                Retention policy updated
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

          <p className="text-xs leading-relaxed text-muted-foreground">
            This is a frontend prototype, so documents and deletion are simulated with demo
            data. The retention setting is saved for this browser session.
          </p>
        </div>
      </Panel>
    </div>
  )
}
