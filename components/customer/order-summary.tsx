'use client'

import { formatCurrency } from '@/lib/format'
import { PAPER_LABELS } from '@/lib/pricing'
import type {
  PriceBreakdown,
  PrintDocument,
  PrintPreferences,
  Pricing,
} from '@/lib/types'

interface OrderSummaryProps {
  document: PrintDocument | null
  documents?: PrintDocument[]
  preferences: PrintPreferences
  breakdown: PriceBreakdown | null
  pricing: Pricing
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium break-all text-foreground">
        {value}
      </dd>
    </div>
  )
}

function BreakdownRow({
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

export function OrderSummary({
  document,
  documents,
  preferences,
  breakdown,
  pricing,
}: OrderSummaryProps) {
  if (!document || !breakdown) {
    return (
      <p className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-5 text-sm text-muted-foreground">
        Upload at least one document to see your order summary and estimated price.
      </p>
    )
  }

  const fileList = documents && documents.length > 0 ? documents : [document]
  const extras: string[] = []
  if (preferences.staple) extras.push('Stapled')
  if (preferences.collate && preferences.copies > 1) extras.push('Collated')

  const pagesLabel =
    preferences.pageSelection === 'custom'
      ? `${preferences.selectedPages} of ${document.pages} pages (${preferences.pageRange})`
      : `${document.pages} ${document.pages === 1 ? 'page' : 'pages'}${
          fileList.length > 1 ? ` across ${fileList.length} files` : ''
        }`

  return (
    <div className="rounded-lg border border-border bg-muted/30">
      <dl className="divide-y divide-border px-4 py-2">
        {fileList.length > 1 ? (
          <div className="flex flex-col gap-1.5 py-2">
            <dt className="text-sm text-muted-foreground">
              Documents ({fileList.length} files)
            </dt>
            <dd className="flex flex-col gap-1">
              {fileList.map((f, idx) => {
                const fSpec = preferences.filePageRanges?.[idx]
                const rangeText =
                  fSpec?.pageSelection === 'custom' && fSpec.pageRange
                    ? ` · pages ${fSpec.pageRange} (${fSpec.selectedPages}p)`
                    : ''
                return (
                  <div
                    key={f.id ?? `${f.name}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs font-medium text-foreground"
                  >
                    <span className="truncate">{f.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {f.pages} {f.pages === 1 ? 'page' : 'pages'}
                      {rangeText}
                    </span>
                  </div>
                )
              })}
            </dd>
          </div>
        ) : (
          <Row label="Document" value={document.name} />
        )}
        <Row label="Total pages" value={pagesLabel} />
        <Row
          label="Number of copies"
          value={`${preferences.copies} ${preferences.copies === 1 ? 'copy' : 'copies'}`}
        />
        <Row
          label="Printing type"
          value={`${preferences.color === 'bw' ? 'Black & White' : 'Colour'} · ${
            preferences.sides === 'single' ? 'Single-sided' : 'Double-sided'
          }`}
        />
        <Row label="Paper size" value={PAPER_LABELS[preferences.paper]} />
        <Row label="Additional options" value={extras.length > 0 ? extras.join(', ') : 'None'} />
      </dl>

      <div className="border-t border-border bg-card px-4 py-4">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Price breakdown
        </p>
        <div className="mt-2">
          <BreakdownRow
            label={preferences.color === 'bw' ? 'Black & White printing' : 'Colour printing'}
            detail={`${breakdown.sheetsTotal} ${
              breakdown.sheetsTotal === 1 ? 'sheet' : 'sheets'
            } × ${formatCurrency(breakdown.ratePerSheet)}${
              preferences.sides === 'double' ? ' (double-sided)' : ''
            }`}
            value={formatCurrency(breakdown.printCost)}
          />
          {breakdown.paperCost > 0 ? (
            <BreakdownRow
              label={`${PAPER_LABELS[preferences.paper]} paper surcharge`}
              detail={`${breakdown.sheetsTotal} × ${formatCurrency(breakdown.paperRate)} per sheet`}
              value={formatCurrency(breakdown.paperCost)}
            />
          ) : null}
          {breakdown.stapleCost > 0 ? (
            <BreakdownRow
              label="Stapling"
              detail={`${preferences.copies} ${
                preferences.copies === 1 ? 'copy' : 'copies'
              } × ${formatCurrency(pricing.staplePerCopy)}`}
              value={formatCurrency(breakdown.stapleCost)}
            />
          ) : null}
          {breakdown.serviceCharge > 0 ? (
            <BreakdownRow
              label="Service charge"
              detail="Per order"
              value={formatCurrency(breakdown.serviceCharge)}
            />
          ) : null}
        </div>

        <div className="mt-2 flex items-center justify-between gap-4 border-t border-border pt-3">
          <div>
            <p className="text-sm font-semibold text-foreground">Estimated price</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pay at the counter when you collect your prints.
            </p>
          </div>
          <p className="tabular text-xl font-semibold text-foreground">
            {formatCurrency(breakdown.total)}
          </p>
        </div>
      </div>
    </div>
  )
}
