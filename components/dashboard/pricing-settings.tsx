'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, RotateCcw } from 'lucide-react'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ErrorText, PageHeader, Panel, PanelHeader } from '@/components/section'
import { formatCurrency } from '@/lib/format'
import { calculatePrice, DEFAULT_PRICING } from '@/lib/pricing'
import type { Pricing } from '@/lib/types'
import { cn } from '@/lib/utils'

type PriceForm = Record<keyof Pricing, string>

const FIELD_GROUPS: {
  title: string
  helper: string
  fields: { key: keyof Pricing; label: string }[]
  columns: string
}[] = [
  {
    title: 'Printing rates',
    helper: 'Charged per printed sheet. Double-sided means 2 pages on one sheet.',
    columns: 'sm:grid-cols-2',
    fields: [
      { key: 'bwSingle', label: 'Black & White · Single-sided' },
      { key: 'bwDouble', label: 'Black & White · Double-sided' },
      { key: 'colorSingle', label: 'Colour · Single-sided' },
      { key: 'colorDouble', label: 'Colour · Double-sided' },
    ],
  },
  {
    title: 'Paper surcharge',
    helper: 'Added on top of the printing rate for every sheet. Enter 0 if paper is included.',
    columns: 'sm:grid-cols-3',
    fields: [
      { key: 'paperA4', label: 'A4 paper' },
      { key: 'paperA3', label: 'A3 paper' },
      { key: 'paperLegal', label: 'Legal paper' },
    ],
  },
  {
    title: 'Additional charges',
    helper: 'Optional service charges shown in the customer’s price breakdown.',
    columns: 'sm:grid-cols-2',
    fields: [
      { key: 'staplePerCopy', label: 'Stapling (per copy)' },
      { key: 'serviceCharge', label: 'Service charge (per order)' },
    ],
  },
]

function toForm(pricing: Pricing): PriceForm {
  return {
    bwSingle: String(pricing.bwSingle),
    bwDouble: String(pricing.bwDouble),
    colorSingle: String(pricing.colorSingle),
    colorDouble: String(pricing.colorDouble),
    paperA4: String(pricing.paperA4),
    paperA3: String(pricing.paperA3),
    paperLegal: String(pricing.paperLegal),
    staplePerCopy: String(pricing.staplePerCopy),
    serviceCharge: String(pricing.serviceCharge),
  }
}

function parseForm(form: PriceForm): { pricing: Pricing; invalid: (keyof Pricing)[] } {
  const keys = Object.keys(form) as (keyof Pricing)[]
  const pricing = {} as Pricing
  const invalid: (keyof Pricing)[] = []

  for (const key of keys) {
    const raw = form[key].trim()
    const value = raw === '' ? Number.NaN : Number(raw)
    if (!Number.isFinite(value) || value < 0 || value > 10000) {
      invalid.push(key)
      pricing[key] = 0
    } else {
      pricing[key] = Math.round(value * 100) / 100
    }
  }

  return { pricing, invalid }
}

function PreviewLine({
  label,
  detail,
  value,
}: {
  label: string
  detail: string
  value: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <div>
        <p className="text-sm text-foreground">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
      </div>
      <p className="tabular shrink-0 text-sm font-medium text-foreground">{value}</p>
    </div>
  )
}

export function PricingSettings() {
  const { pricing, updatePricing, shop } = useStore()
  const [form, setForm] = useState<PriceForm>(() => toForm(pricing))
  const [attempted, setAttempted] = useState(false)
  const [saved, setSaved] = useState(false)

  const { pricing: parsed, invalid } = useMemo(() => parseForm(form), [form])
  const hasErrors = invalid.length > 0

  const example = useMemo(
    () =>
      calculatePrice(
        { pages: 20, copies: 2, color: 'color', sides: 'double', paper: 'a3', staple: true },
        parsed,
      ),
    [parsed],
  )

  function updateField(key: keyof Pricing, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    setSaved(false)
    if (hasErrors) return
    updatePricing(parsed)
    setForm(toForm(parsed))
    setSaved(true)
  }

  function resetToDefaults() {
    setForm(toForm(DEFAULT_PRICING))
    setAttempted(false)
    setSaved(false)
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Pricing Settings"
        description="Set the rates customers see when they calculate a price on your ordering page. All prices are in Indian Rupees (₹)."
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Panel>
          <PanelHeader
            title="Your rates"
            description="Changes apply to new customer orders as soon as you save."
          />
          <form onSubmit={handleSave} noValidate className="flex flex-col gap-6 p-4 sm:p-5">
            {FIELD_GROUPS.map((group) => (
              <fieldset key={group.title}>
                <legend className="text-sm font-semibold text-foreground">
                  {group.title}
                </legend>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {group.helper}
                </p>
                <div className={cn('mt-3 grid gap-4', group.columns)}>
                  {group.fields.map((field) => {
                    const showError = invalid.includes(field.key)
                    return (
                      <div key={field.key} className="flex flex-col gap-1.5">
                        <label
                          htmlFor={`price-${field.key}`}
                          className="text-sm font-medium text-foreground"
                        >
                          {field.label}
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                            ₹
                          </span>
                          <Input
                            id={`price-${field.key}`}
                            type="text"
                            inputMode="decimal"
                            value={form[field.key]}
                            onChange={(event) =>
                              updateField(field.key, event.target.value.slice(0, 8))
                            }
                            aria-invalid={showError}
                            className="tabular h-10 bg-card pl-7"
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </fieldset>
            ))}

            {attempted && hasErrors ? (
              <ErrorText>
                Enter a valid price of 0 or more in every field, for example 1.5.
              </ErrorText>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <Button type="submit" className="h-10 px-4">
                Save prices
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-10 gap-1.5 px-3.5"
                onClick={resetToDefaults}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reset to defaults
              </Button>
              {saved ? (
                <p
                  role="status"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-success"
                >
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Pricing updated
                </p>
              ) : null}
            </div>
          </form>
        </Panel>

        <Panel className="lg:sticky lg:top-20">
          <PanelHeader
            title="Price preview"
            description="Example: 20 pages, 2 copies, Colour, Double-sided, A3, stapled."
          />
          <div className="p-4 sm:p-5">
            {hasErrors ? (
              <p className="rounded-lg border border-dashed border-border bg-muted/40 px-3.5 py-4 text-sm text-muted-foreground">
                Fix the highlighted prices to see the preview.
              </p>
            ) : (
              <>
                <div>
                  <PreviewLine
                    label="Colour printing"
                    detail={`${example.sheetsTotal} sheets × ${formatCurrency(example.ratePerSheet)}`}
                    value={formatCurrency(example.printCost)}
                  />
                  <PreviewLine
                    label="A3 paper surcharge"
                    detail={`${example.sheetsTotal} sheets × ${formatCurrency(example.paperRate)}`}
                    value={formatCurrency(example.paperCost)}
                  />
                  <PreviewLine
                    label="Stapling"
                    detail={`2 copies × ${formatCurrency(parsed.staplePerCopy)}`}
                    value={formatCurrency(example.stapleCost)}
                  />
                  <PreviewLine
                    label="Service charge"
                    detail="Per order"
                    value={formatCurrency(example.serviceCharge)}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-4 border-t border-border pt-3">
                  <p className="text-sm font-semibold text-foreground">Estimated total</p>
                  <p className="tabular text-lg font-semibold text-foreground">
                    {formatCurrency(example.total)}
                  </p>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {example.sheetsPerCopy} sheets per copy for 20 double-sided pages. This
                  is the same breakdown customers see in the order summary.
                </p>
              </>
            )}

            <Link
              href={`/shop/${shop.slug}`}
              className="mt-4 inline-flex text-sm font-medium text-primary underline underline-offset-2 hover:text-primary/80"
            >
              Open customer ordering page
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  )
}
