import type {
  ColorMode,
  PaperSize,
  PriceBreakdown,
  Pricing,
  PrintPreferences,
  SidesMode,
} from './types'

export const DEFAULT_PRICING: Pricing = {
  bwSingle: 1.5,
  bwDouble: 2.5,
  colorSingle: 6,
  colorDouble: 10,
  paperA4: 0,
  paperA3: 4,
  paperLegal: 1,
  staplePerCopy: 5,
  serviceCharge: 2,
}

const round2 = (value: number) => Math.round(value * 100) / 100

export function printRate(
  pricing: Pricing,
  color: ColorMode,
  sides: SidesMode,
): number {
  if (color === 'bw') return sides === 'single' ? pricing.bwSingle : pricing.bwDouble
  return sides === 'single' ? pricing.colorSingle : pricing.colorDouble
}

export function paperRate(pricing: Pricing, paper: PaperSize): number {
  if (paper === 'a3') return pricing.paperA3
  if (paper === 'legal') return pricing.paperLegal
  return pricing.paperA4
}

export function sheetsPerCopy(pages: number, sides: SidesMode): number {
  if (pages <= 0) return 0
  return sides === 'single' ? pages : Math.ceil(pages / 2)
}

export interface PriceInput {
  pages: number
  copies: number
  color: ColorMode
  sides: SidesMode
  paper: PaperSize
  staple: boolean
}

export function calculatePrice(
  input: PriceInput,
  pricing: Pricing,
  options: { stapleSupported?: boolean } = {},
): PriceBreakdown {
  const perCopy = sheetsPerCopy(input.pages, input.sides)
  const sheetsTotal = perCopy * input.copies
  const ratePerSheet = printRate(pricing, input.color, input.sides)
  const paper = paperRate(pricing, input.paper)
  const stapleSupported = options.stapleSupported ?? true

  const printCost = round2(sheetsTotal * ratePerSheet)
  const paperCost = round2(sheetsTotal * paper)
  const stapleCost =
    input.staple && stapleSupported ? round2(input.copies * pricing.staplePerCopy) : 0
  const serviceCharge = pricing.serviceCharge
  const total = round2(printCost + paperCost + stapleCost + serviceCharge)

  return {
    ratePerSheet,
    paperRate: paper,
    sheetsPerCopy: perCopy,
    sheetsTotal,
    printCost,
    paperCost,
    stapleCost,
    serviceCharge,
    total,
  }
}

/**
 * Expands a page range string such as "1-5, 8, 11-12" into unique page numbers
 * within 1..totalPages. Returns an empty array when nothing valid can be parsed.
 */
export function parsePageRange(totalPages: number, range: string): number[] {
  const selected = new Set<number>()
  for (const rawToken of range.split(',')) {
    const token = rawToken.trim()
    if (!token) continue

    const rangeMatch = token.match(/^(\d+)\s*[-–]\s*(\d+)$/)
    if (rangeMatch) {
      const start = Number(rangeMatch[1])
      const end = Number(rangeMatch[2])
      if (!start || !end || start > end) continue
      for (let page = Math.max(1, start); page <= Math.min(totalPages, end); page++) {
        selected.add(page)
      }
      continue
    }

    if (/^\d+$/.test(token)) {
      const page = Number(token)
      if (page >= 1 && page <= totalPages) selected.add(page)
    }
  }
  return Array.from(selected).sort((a, b) => a - b)
}

export function describePreferences(preferences: PrintPreferences): string {
  const color = preferences.color === 'bw' ? 'Black & White' : 'Colour'
  const sides = preferences.sides === 'single' ? 'Single-sided' : 'Double-sided'
  return `${color} · ${sides} · ${preferences.paper.toUpperCase()}`
}

export function describePrintType(preferences: PrintPreferences): string {
  const color = preferences.color === 'bw' ? 'B&W' : 'Colour'
  const sides = preferences.sides === 'single' ? 'Single-sided' : 'Double-sided'
  return `${color}, ${sides}`
}

export const PAPER_LABELS: Record<PaperSize, string> = {
  a4: 'A4',
  a3: 'A3',
  legal: 'Legal',
}

export function computeCustomBreakdown(
  prefs: PrintPreferences,
  pricing: Pricing,
  stapleSupported: boolean,
): PriceBreakdown {
  return calculatePrice(
    {
      pages: prefs.selectedPages,
      copies: prefs.copies,
      color: prefs.color,
      sides: prefs.sides,
      paper: prefs.paper,
      staple: prefs.staple,
    },
    pricing,
    { stapleSupported },
  )
}
