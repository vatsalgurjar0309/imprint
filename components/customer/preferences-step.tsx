'use client'

import { Minus, Plus } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { ErrorText } from '@/components/section'
import { formatCurrency } from '@/lib/format'
import { paperRate, parsePageRange, printRate } from '@/lib/pricing'
import type {
  PaperSize,
  PreferenceDraft,
  Pricing,
  PrintDocument,
  ShopSettings,
} from '@/lib/types'
import { cn } from '@/lib/utils'

interface PreferencesStepProps {
  preferences: PreferenceDraft
  onChange: (patch: Partial<PreferenceDraft>) => void
  document: PrintDocument | null
  documents?: PrintDocument[]
  pricing: Pricing
  settings: ShopSettings
}

interface OptionTileProps {
  name: string
  checked: boolean
  onChange: () => void
  title: string
  subtitle?: string
  disabled?: boolean
}

function OptionTile({
  name,
  checked,
  onChange,
  title,
  subtitle,
  disabled,
}: OptionTileProps) {
  return (
    <label
      className={cn(
        'flex items-start justify-between gap-2 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50',
        checked
          ? 'border-primary bg-info-soft'
          : 'border-border bg-card hover:border-primary/40',
        disabled ? 'cursor-not-allowed opacity-50 hover:border-border' : 'cursor-pointer',
      )}
    >
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        {subtitle ? (
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
          checked ? 'border-primary' : 'border-input',
        )}
        aria-hidden="true"
      >
        {checked ? <span className="size-2 rounded-full bg-primary" /> : null}
      </span>
    </label>
  )
}

function CheckRow({
  checked,
  onChange,
  title,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  title: string
  description: string
  disabled?: boolean
}) {
  return (
    <label
      className={cn(
        'flex items-start gap-3 rounded-lg border p-3 transition-colors',
        checked ? 'border-primary/50 bg-info-soft/60' : 'border-border bg-card',
        disabled
          ? 'cursor-not-allowed opacity-60'
          : 'cursor-pointer hover:border-primary/40',
      )}
    >
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-primary"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
    </label>
  )
}

const GROUP_LABEL =
  'text-xs font-semibold tracking-wide text-muted-foreground uppercase'

export function PreferencesStep({
  preferences,
  onChange,
  document,
  documents,
  pricing,
  settings,
}: PreferencesStepProps) {
  const pages = document?.pages ?? 0
  const fileList = documents && documents.length > 0 ? documents : document ? [document] : []
  const multiFile = fileList.length > 1

  const selectedCustomPages =
    document && preferences.pageSelection === 'custom' && !multiFile
      ? parsePageRange(document.pages, preferences.pageRange)
      : []

  function getFileSpec(index: number) {
    return (
      preferences.fileRanges?.[index] ?? {
        pageSelection: 'all' as const,
        pageRange: '',
      }
    )
  }

  function updateFileSpec(
    index: number,
    patch: { pageSelection?: 'all' | 'custom'; pageRange?: string },
  ) {
    const next = fileList.map((_, i) => {
      const curr = getFileSpec(i)
      return i === index ? { ...curr, ...patch } : curr
    })
    onChange({ fileRanges: next })
  }

  const paperOptions: { value: PaperSize; label: string }[] = [
    { value: 'a4', label: 'A4' },
    { value: 'a3', label: 'A3' },
    { value: 'legal', label: 'Legal' },
  ]

  function paperSubtitle(paper: PaperSize) {
    const rate = paperRate(pricing, paper)
    if (rate <= 0) return 'No extra charge'
    return `+${formatCurrency(rate)} per sheet`
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Printing colour */}
      <fieldset>
        <legend className={GROUP_LABEL}>Printing colour</legend>
        <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <OptionTile
            name="print-color"
            checked={preferences.color === 'bw'}
            onChange={() => onChange({ color: 'bw' })}
            title="Black & White"
            subtitle={`${formatCurrency(printRate(pricing, 'bw', preferences.sides))} per sheet`}
          />
          <OptionTile
            name="print-color"
            checked={preferences.color === 'color'}
            onChange={() => onChange({ color: 'color' })}
            title="Colour"
            subtitle={`${formatCurrency(printRate(pricing, 'color', preferences.sides))} per sheet`}
          />
        </div>
      </fieldset>

      {/* Sides */}
      <fieldset>
        <legend className={GROUP_LABEL}>Printing sides</legend>
        <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <OptionTile
            name="print-sides"
            checked={preferences.sides === 'single'}
            onChange={() => onChange({ sides: 'single' })}
            title="Single-sided"
            subtitle="One page printed on each sheet"
          />
          <OptionTile
            name="print-sides"
            checked={preferences.sides === 'double'}
            onChange={() => onChange({ sides: 'double' })}
            title="Double-sided"
            subtitle="Two pages printed on each sheet"
          />
        </div>
      </fieldset>

      {/* Paper size */}
      <fieldset>
        <legend className={GROUP_LABEL}>Paper size</legend>
        <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {paperOptions.map((option) => (
            <OptionTile
              key={option.value}
              name="paper-size"
              checked={preferences.paper === option.value}
              onChange={() => onChange({ paper: option.value })}
              title={option.label}
              subtitle={paperSubtitle(option.value)}
            />
          ))}
        </div>
      </fieldset>

      {/* Copies and page selection */}
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className={GROUP_LABEL} id="copies-label">
            Copies
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              aria-label="Decrease copies"
              className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
              disabled={preferences.copies <= 1}
              onClick={() => onChange({ copies: Math.max(1, preferences.copies - 1) })}
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <input
              type="number"
              min={1}
              max={100}
              inputMode="numeric"
              aria-labelledby="copies-label"
              value={preferences.copies}
              onChange={(event) => {
                const next = Number(event.target.value)
                if (!Number.isFinite(next)) return
                onChange({ copies: Math.min(100, Math.max(1, Math.round(next))) })
              }}
              className="tabular h-10 w-16 rounded-lg border border-input bg-card text-center text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button
              type="button"
              aria-label="Increase copies"
              className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
              disabled={preferences.copies >= 100}
              onClick={() => onChange({ copies: Math.min(100, preferences.copies + 1) })}
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
            <span className="ml-1 text-xs text-muted-foreground">Max 100</span>
          </div>
        </div>

        <fieldset>
          <legend className={GROUP_LABEL}>Page selection</legend>
          {!document ? (
            <p className="mt-2.5 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
              Upload a document above to choose pages.
            </p>
          ) : (
            <>
              <div className="mt-2.5 grid grid-cols-2 gap-3">
                <OptionTile
                  name="page-selection"
                  checked={preferences.pageSelection === 'all'}
                  onChange={() => onChange({ pageSelection: 'all', pageRange: '' })}
                  title="All pages"
                  subtitle={`${pages} ${pages === 1 ? 'page' : 'pages'}`}
                />
                <OptionTile
                  name="page-selection"
                  checked={preferences.pageSelection === 'custom'}
                  onChange={() => onChange({ pageSelection: 'custom' })}
                  title="Custom range"
                  subtitle="Pick specific pages"
                />
              </div>
              {preferences.pageSelection === 'custom' ? (
                multiFile ? (
                  <div className="mt-3 flex flex-col gap-2.5">
                    {fileList.map((f, idx) => {
                      const spec = getFileSpec(idx)
                      const customIds =
                        spec.pageSelection === 'custom'
                          ? parsePageRange(f.pages, spec.pageRange)
                          : []
                      const invalidRange =
                        spec.pageSelection === 'custom' && customIds.length === 0

                      return (
                        <div
                          key={f.id ?? `${f.name}-${idx}`}
                          className="rounded-lg border border-border bg-muted/30 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 truncate text-xs font-semibold text-foreground">
                              {idx + 1}. {f.name}{' '}
                              <span className="font-normal text-muted-foreground">
                                ({f.pages}p)
                              </span>
                            </p>
                            <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  updateFileSpec(idx, {
                                    pageSelection: 'all',
                                    pageRange: '',
                                  })
                                }
                                className={cn(
                                  'rounded px-2 py-0.5 font-medium transition-colors',
                                  spec.pageSelection === 'all'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground',
                                )}
                              >
                                All ({f.pages})
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateFileSpec(idx, { pageSelection: 'custom' })
                                }
                                className={cn(
                                  'rounded px-2 py-0.5 font-medium transition-colors',
                                  spec.pageSelection === 'custom'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground',
                                )}
                              >
                                Custom
                              </button>
                            </div>
                          </div>

                          {spec.pageSelection === 'custom' ? (
                            <div className="mt-2">
                              <Input
                                value={spec.pageRange}
                                onChange={(event) =>
                                  updateFileSpec(idx, {
                                    pageRange: event.target.value.slice(0, 60),
                                  })
                                }
                                placeholder={`e.g. 1-${Math.min(3, f.pages)}`}
                                aria-label={`Custom page range for ${f.name}`}
                                aria-invalid={invalidRange}
                                className="h-9 bg-card text-xs"
                              />
                              {customIds.length > 0 ? (
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                  {customIds.length} of {f.pages} pages selected
                                </p>
                              ) : (
                                <div className="mt-1">
                                  <ErrorText>
                                    Enter pages between 1 and {f.pages} (e.g. 1-3, 5).
                                  </ErrorText>
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="mt-3">
                    <Input
                      value={preferences.pageRange}
                      onChange={(event) =>
                        onChange({ pageRange: event.target.value.slice(0, 60) })
                      }
                      placeholder="e.g. 1-5, 8, 11-12"
                      aria-label="Custom page range"
                      aria-invalid={selectedCustomPages.length === 0}
                      className="h-10 max-w-xs bg-card"
                    />
                    {selectedCustomPages.length > 0 ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {selectedCustomPages.length} of {pages}{' '}
                        {pages === 1 ? 'page' : 'pages'} selected
                      </p>
                    ) : (
                      <div className="mt-1.5">
                        <ErrorText>
                          Enter page numbers between 1 and {pages}, like 1-5 or 8.
                        </ErrorText>
                      </div>
                    )}
                  </div>
                )
              ) : null}
            </>
          )}
        </fieldset>
      </div>

      {/* Additional options */}
      <fieldset>
        <legend className={GROUP_LABEL}>Additional options</legend>
        <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CheckRow
            checked={preferences.collate && preferences.copies > 1}
            disabled={preferences.copies < 2}
            onChange={(checked) => onChange({ collate: checked })}
            title="Collate copies"
            description={
              preferences.copies < 2
                ? 'Available when you print more than one copy.'
                : 'Keep every copy in page order.'
            }
          />
          <CheckRow
            checked={preferences.staple && settings.stapleSupported}
            disabled={!settings.stapleSupported}
            onChange={(checked) => onChange({ staple: checked })}
            title="Stapling"
            description={
              settings.stapleSupported
                ? `${formatCurrency(pricing.staplePerCopy)} per copy · Staple each set of pages.`
                : 'Stapling is not offered by this shop.'
            }
          />
        </div>
      </fieldset>
    </div>
  )
}
