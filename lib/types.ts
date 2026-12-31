export type ColorMode = 'bw' | 'color'
export type SidesMode = 'single' | 'double'
export type PaperSize = 'a4' | 'a3' | 'legal'
export type PageSelection = 'all' | 'custom'

export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'printing'
  | 'ready'
  | 'completed'
  | 'rejected'

export type PaymentStatus = 'paid' | 'unpaid'
export type Priority = 'normal' | 'urgent'

export interface FilePagePreference {
  name?: string
  pageSelection: PageSelection
  pageRange: string
  selectedPages: number
}

export interface PrintPreferences {
  color: ColorMode
  sides: SidesMode
  paper: PaperSize
  copies: number
  pageSelection: PageSelection
  pageRange: string
  selectedPages: number
  filePageRanges?: FilePagePreference[]
  collate: boolean
  staple: boolean
}

export interface PrintDocument {
  id?: string
  name: string
  sizeKb: number
  pages: number
  deletedAt?: string | null
  deletionScheduledAt?: string | null
}

/** Customer selections before page counts are resolved. */
export interface PreferenceDraft {
  color: ColorMode
  sides: SidesMode
  paper: PaperSize
  copies: number
  pageSelection: PageSelection
  pageRange: string
  fileRanges?: { pageSelection: PageSelection; pageRange: string }[]
  collate: boolean
  staple: boolean
}

export interface PriceBreakdown {
  ratePerSheet: number
  paperRate: number
  sheetsPerCopy: number
  sheetsTotal: number
  printCost: number
  paperCost: number
  stapleCost: number
  serviceCharge: number
  total: number
}

export interface Pricing {
  bwSingle: number
  bwDouble: number
  colorSingle: number
  colorDouble: number
  paperA4: number
  paperA3: number
  paperLegal: number
  staplePerCopy: number
  serviceCharge: number
}

export interface Order {
  id: string
  shopId: string
  customerName: string
  customerPhone: string
  document: PrintDocument
  documents?: PrintDocument[]
  preferences: PrintPreferences
  breakdown: PriceBreakdown
  amount: number
  status: OrderStatus
  payment: PaymentStatus
  priority: Priority
  machine: string | null
  createdAt: number
  acceptedAt?: number
  completedAt?: number
  rejectedAt?: number
  rejectionReason?: string
}

export type RetentionDays = 0 | 1 | 3 | 4 | 5 | 7

export interface ShopSettings {
  acceptingOrders: boolean
  stapleSupported: boolean
  /** 0 means documents are deleted immediately after an order is completed. */
  retentionDays: RetentionDays
  maxFileSizeMb: number
  maxFilesPerOrder: number
  storageQuotaMb: number
  requirePresenceCheck: boolean
  shopLatitude: number | null
  shopLongitude: number | null
  presenceRadiusMeters: number
  counterPin?: string
}

export interface Shop {
  id: string
  slug: string
  name: string
  address: string
  phone: string
  hours: string
}

export interface CustomerProfile {
  name: string
  phone: string
}

export interface NewOrderInput {
  customerName: string
  customerPhone: string
  document: PrintDocument
  preferences: PrintPreferences
}
