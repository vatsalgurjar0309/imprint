import { calculatePrice } from './pricing'
import { startOfDay } from './format'
import {
  DEFAULT_PRICING,
} from './pricing'
import type {
  CustomerProfile,
  Order,
  OrderStatus,
  PrintDocument,
  PrintPreferences,
  Pricing,
  Shop,
  VaultDocument,
} from './types'

export const SHOP: Shop = {
  id: 'shop-1',
  slug: 'sharma-digital-press',
  name: 'Sharma Digital Press',
  address: 'Shop 4, 12 MG Road, Near City Library, Pune 411001',
  phone: '+91 98220 41123',
  hours: 'Mon–Sat · 9:00 AM – 8:30 PM',
}

export const MACHINES = ['M1', 'M2', 'M3'] as const

export const DEFAULT_SETTINGS = {
  acceptingOrders: true,
  stapleSupported: true,
  retentionDays: 7 as const,
}

export const DEMO_CUSTOMER: CustomerProfile = {
  name: 'Aarav Mehta',
  phone: '9876543210',
}

export const SAMPLE_UPLOAD: PrintDocument = {
  name: 'Data_Structures_Unit3_Notes.pdf',
  sizeKb: 2400,
  pages: 24,
}

export const SUPPORTED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png']

export const SEED_VAULT: VaultDocument[] = [
  {
    id: 'doc-1',
    name: 'Resume_AaravMehta.pdf',
    sizeKb: 180,
    pages: 2,
    addedAt: Date.now() - 6 * 24 * 60 * 60 * 1000,
  },
  {
    id: 'doc-2',
    name: 'College_ID_Card.jpg',
    sizeKb: 420,
    pages: 1,
    addedAt: Date.now() - 12 * 24 * 60 * 60 * 1000,
  },
  {
    id: 'doc-3',
    name: 'Seminar_Report.docx',
    sizeKb: 760,
    pages: 14,
    addedAt: Date.now() - 21 * 24 * 60 * 60 * 1000,
  },
]

interface SeedSpec {
  id: string
  customerName: string
  customerPhone: string
  doc: PrintDocument
  color: PrintPreferences['color']
  sides: PrintPreferences['sides']
  paper: PrintPreferences['paper']
  copies: number
  pageRange?: string
  collate?: boolean
  staple?: boolean
  status: OrderStatus
  payment?: Order['payment']
  priority?: Order['priority']
  machine?: string | null
  createdAt: number
  acceptedAt?: number
  completedAt?: number
  rejectedAt?: number
  rejectionReason?: string
}

function buildOrder(spec: SeedSpec, pricing: Pricing): Order {
  const range = spec.pageRange ?? ''
  const custom = range.length > 0
  const selectedPages = custom
    ? range
        .split(',')
        .flatMap((token) => {
          const [from, to] = token.trim().split('-').map(Number)
          if (!from) return []
          if (!to) return [from]
          return Array.from({ length: to - from + 1 }, (_, index) => from + index)
        })
        .filter((page) => page >= 1 && page <= spec.doc.pages).length
    : spec.doc.pages

  const preferences: PrintPreferences = {
    color: spec.color,
    sides: spec.sides,
    paper: spec.paper,
    copies: spec.copies,
    pageSelection: custom ? 'custom' : 'all',
    pageRange: range,
    selectedPages,
    collate: spec.collate ?? false,
    staple: spec.staple ?? false,
  }

  const breakdown = calculatePrice(
    {
      pages: selectedPages,
      copies: spec.copies,
      color: spec.color,
      sides: spec.sides,
      paper: spec.paper,
      staple: preferences.staple,
    },
    pricing,
  )

  return {
    id: spec.id,
    shopId: SHOP.id,
    customerName: spec.customerName,
    customerPhone: spec.customerPhone,
    document: spec.doc,
    preferences,
    breakdown,
    amount: breakdown.total,
    status: spec.status,
    payment: spec.payment ?? 'unpaid',
    priority: spec.priority ?? 'normal',
    machine: spec.machine ?? null,
    createdAt: spec.createdAt,
    acceptedAt: spec.acceptedAt,
    completedAt: spec.completedAt,
    rejectedAt: spec.rejectedAt,
    rejectionReason: spec.rejectionReason,
  }
}

export function buildSeedOrders(): Order[] {
  const now = Date.now()
  const todayStart = startOfDay(now)
  const day = (daysAgo: number, hour: number, minute: number) => {
    const date = new Date(now)
    date.setDate(date.getDate() - daysAgo)
    date.setHours(hour, minute, 0, 0)
    return date.getTime()
  }
  const todayAgo = (minutes: number) => Math.max(todayStart + 60000, now - minutes * 60000)

  const specs: SeedSpec[] = [
    {
      id: 'PF-1024',
      customerName: 'Aarav Mehta',
      customerPhone: '9876543210',
      doc: { name: 'Aadhaar_Copy.jpg', pages: 1, sizeKb: 420 },
      color: 'bw',
      sides: 'single',
      paper: 'a4',
      copies: 2,
      status: 'completed',
      payment: 'paid',
      machine: 'M1',
      createdAt: day(11, 11, 15),
      acceptedAt: day(11, 11, 20),
      completedAt: day(11, 11, 40),
    },
    {
      id: 'PF-1025',
      customerName: 'Priya Nair',
      customerPhone: '9833001122',
      doc: { name: 'Chemistry_Question_Bank.pdf', pages: 16, sizeKb: 1800 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 1,
      staple: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M2',
      createdAt: day(9, 17, 5),
      acceptedAt: day(9, 17, 12),
      completedAt: day(9, 17, 25),
    },
    {
      id: 'PF-1026',
      customerName: 'Rahul Deshmukh',
      customerPhone: '9823098765',
      doc: { name: 'Legal_Agreement_Draft.pdf', pages: 18, sizeKb: 1450 },
      color: 'bw',
      sides: 'double',
      paper: 'legal',
      copies: 1,
      status: 'rejected',
      machine: null,
      createdAt: day(8, 12, 40),
      rejectedAt: day(8, 12, 50),
      rejectionReason: 'Document was password protected',
    },
    {
      id: 'PF-1027',
      customerName: 'Aarav Mehta',
      customerPhone: '9876543210',
      doc: { name: 'Resume_AaravMehta.pdf', pages: 2, sizeKb: 180 },
      color: 'color',
      sides: 'single',
      paper: 'a4',
      copies: 3,
      status: 'completed',
      payment: 'paid',
      machine: 'M1',
      createdAt: day(6, 10, 5),
      acceptedAt: day(6, 10, 10),
      completedAt: day(6, 10, 18),
    },
    {
      id: 'PF-1028',
      customerName: 'Ananya Iyer',
      customerPhone: '9845012345',
      doc: { name: 'Project_Report_Final.docx', pages: 48, sizeKb: 3200 },
      color: 'color',
      sides: 'double',
      paper: 'a4',
      copies: 1,
      staple: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M2',
      createdAt: day(5, 15, 20),
      acceptedAt: day(5, 15, 28),
      completedAt: day(5, 16, 5),
    },
    {
      id: 'PF-1029',
      customerName: 'Mohit Verma',
      customerPhone: '9765432109',
      doc: { name: 'ID_Card_Scan.png', pages: 1, sizeKb: 640 },
      color: 'color',
      sides: 'single',
      paper: 'a4',
      copies: 4,
      status: 'completed',
      payment: 'paid',
      machine: 'M1',
      createdAt: day(4, 18, 30),
      acceptedAt: day(4, 18, 35),
      completedAt: day(4, 18, 42),
    },
    {
      id: 'PF-1030',
      customerName: 'Aarav Mehta',
      customerPhone: '9876543210',
      doc: { name: 'Data_Structures_Notes.pdf', pages: 24, sizeKb: 2400 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 2,
      collate: true,
      staple: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M2',
      createdAt: day(4, 11, 10),
      acceptedAt: day(4, 11, 15),
      completedAt: day(4, 11, 30),
    },
    {
      id: 'PF-1031',
      customerName: 'Zoya Khan',
      customerPhone: '9890123456',
      doc: { name: 'Seminar_Report.pdf', pages: 14, sizeKb: 920 },
      color: 'color',
      sides: 'single',
      paper: 'a4',
      copies: 2,
      pageRange: '1-6, 9',
      status: 'rejected',
      machine: null,
      createdAt: day(3, 16, 45),
      rejectedAt: day(3, 16, 55),
      rejectionReason: 'Shop was closing for the day',
    },
    {
      id: 'PF-1032',
      customerName: 'Karan Patel',
      customerPhone: '9822011223',
      doc: { name: 'PAN_Card_Application.pdf', pages: 4, sizeKb: 310 },
      color: 'bw',
      sides: 'single',
      paper: 'a4',
      copies: 1,
      status: 'completed',
      payment: 'paid',
      machine: 'M1',
      createdAt: day(3, 10, 15),
      acceptedAt: day(3, 10, 18),
      completedAt: day(3, 10, 25),
    },
    {
      id: 'PF-1033',
      customerName: 'Sneha Kulkarni',
      customerPhone: '9900112233',
      doc: { name: 'Wedding_Invitation_A3.pdf', pages: 2, sizeKb: 560 },
      color: 'color',
      sides: 'single',
      paper: 'a3',
      copies: 50,
      status: 'completed',
      payment: 'paid',
      machine: 'M3',
      createdAt: day(2, 13, 5),
      acceptedAt: day(2, 13, 12),
      completedAt: day(2, 14, 40),
    },
    {
      id: 'PF-1034',
      customerName: 'Vikram Singh',
      customerPhone: '9850505050',
      doc: { name: 'Monthly_Invoice_Set.pdf', pages: 12, sizeKb: 880 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 3,
      pageRange: '1-8, 12',
      staple: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M1',
      createdAt: day(2, 17, 25),
      acceptedAt: day(2, 17, 30),
      completedAt: day(2, 17, 48),
    },
    {
      id: 'PF-1035',
      customerName: 'Riya Sharma',
      customerPhone: '9812345678',
      doc: { name: 'Physics_Lab_Manual.pdf', pages: 32, sizeKb: 4100 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 1,
      staple: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M2',
      createdAt: day(1, 9, 50),
      acceptedAt: day(1, 9, 55),
      completedAt: day(1, 10, 25),
    },
    {
      id: 'PF-1036',
      customerName: 'Aarav Mehta',
      customerPhone: '9876543210',
      doc: { name: 'Data_Structures_Notes.pdf', pages: 24, sizeKb: 2400 },
      color: 'color',
      sides: 'double',
      paper: 'a4',
      copies: 1,
      collate: true,
      status: 'completed',
      payment: 'unpaid',
      machine: 'M1',
      createdAt: day(1, 14, 10),
      acceptedAt: day(1, 14, 14),
      completedAt: day(1, 14, 40),
    },
    {
      id: 'PF-1037',
      customerName: 'Priya Nair',
      customerPhone: '9833001122',
      doc: { name: 'Chemistry_Question_Bank.pdf', pages: 16, sizeKb: 1800 },
      color: 'color',
      sides: 'single',
      paper: 'a4',
      copies: 1,
      status: 'rejected',
      machine: null,
      createdAt: day(1, 18, 20),
      rejectedAt: day(1, 18, 32),
      rejectionReason: 'Colour printer was out of service',
    },
    {
      id: 'PF-1038',
      customerName: 'Mohit Verma',
      customerPhone: '9765432109',
      doc: { name: 'Thesis_Draft_v3.docx', pages: 64, sizeKb: 5200 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 2,
      collate: true,
      staple: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M2',
      createdAt: day(1, 19, 0),
      acceptedAt: day(1, 19, 6),
      completedAt: day(1, 19, 55),
    },
    {
      id: 'PF-1039',
      customerName: 'Ananya Iyer',
      customerPhone: '9845012345',
      doc: { name: 'Project_Report_Final.docx', pages: 48, sizeKb: 3200 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 2,
      staple: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M2',
      createdAt: todayAgo(285),
      acceptedAt: todayAgo(278),
      completedAt: todayAgo(200),
    },
    {
      id: 'PF-1040',
      customerName: 'Priya Nair',
      customerPhone: '9833001122',
      doc: { name: 'Chemistry_Question_Bank.pdf', pages: 16, sizeKb: 1800 },
      color: 'color',
      sides: 'double',
      paper: 'a4',
      copies: 1,
      collate: true,
      status: 'completed',
      payment: 'paid',
      machine: 'M1',
      createdAt: todayAgo(210),
      acceptedAt: todayAgo(204),
      completedAt: todayAgo(140),
    },
    {
      id: 'PF-1041',
      customerName: 'Rahul Deshmukh',
      customerPhone: '9823098765',
      doc: { name: 'GST_Return_Acknowledgements.pdf', pages: 8, sizeKb: 420 },
      color: 'bw',
      sides: 'single',
      paper: 'a4',
      copies: 1,
      status: 'completed',
      payment: 'unpaid',
      machine: 'M3',
      createdAt: todayAgo(170),
      acceptedAt: todayAgo(165),
      completedAt: todayAgo(95),
    },
    {
      id: 'PF-1042',
      customerName: 'Aarav Mehta',
      customerPhone: '9876543210',
      doc: { name: 'Resume_AaravMehta.pdf', pages: 2, sizeKb: 180 },
      color: 'color',
      sides: 'single',
      paper: 'a4',
      copies: 5,
      status: 'ready',
      machine: 'M1',
      createdAt: todayAgo(130),
      acceptedAt: todayAgo(122),
    },
    {
      id: 'PF-1043',
      customerName: 'Karan Patel',
      customerPhone: '9822011223',
      doc: { name: 'PAN_Card_Application.pdf', pages: 4, sizeKb: 310 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 1,
      status: 'printing',
      priority: 'urgent',
      machine: 'M2',
      createdAt: todayAgo(100),
      acceptedAt: todayAgo(92),
    },
    {
      id: 'PF-1044',
      customerName: 'Ananya Iyer',
      customerPhone: '9845012345',
      doc: { name: 'Project_Report_Final.docx', pages: 48, sizeKb: 3200 },
      color: 'bw',
      sides: 'double',
      paper: 'a4',
      copies: 1,
      staple: true,
      status: 'accepted',
      machine: 'M2',
      createdAt: todayAgo(85),
      acceptedAt: todayAgo(70),
    },
    {
      id: 'PF-1045',
      customerName: 'Vikram Singh',
      customerPhone: '9850505050',
      doc: { name: 'Monthly_Invoice_Set.pdf', pages: 12, sizeKb: 880 },
      color: 'color',
      sides: 'single',
      paper: 'a4',
      copies: 2,
      status: 'accepted',
      priority: 'urgent',
      machine: 'M3',
      createdAt: todayAgo(60),
      acceptedAt: todayAgo(52),
    },
    {
      id: 'PF-1046',
      customerName: 'Riya Sharma',
      customerPhone: '9812345678',
      doc: { name: 'Physics_Lab_Manual.pdf', pages: 32, sizeKb: 4100 },
      color: 'color',
      sides: 'double',
      paper: 'a4',
      copies: 2,
      collate: true,
      staple: true,
      status: 'new',
      machine: null,
      createdAt: todayAgo(34),
    },
    {
      id: 'PF-1047',
      customerName: 'Zoya Khan',
      customerPhone: '9890123456',
      doc: { name: 'ID_Card_Scan.png', pages: 1, sizeKb: 640 },
      color: 'color',
      sides: 'single',
      paper: 'a4',
      copies: 6,
      status: 'new',
      machine: null,
      createdAt: todayAgo(18),
    },
    {
      id: 'PF-1048',
      customerName: 'Sneha Kulkarni',
      customerPhone: '9900112233',
      doc: { name: 'Wedding_Invitation_A3.pdf', pages: 2, sizeKb: 560 },
      color: 'color',
      sides: 'single',
      paper: 'a3',
      copies: 25,
      status: 'new',
      priority: 'urgent',
      machine: null,
      createdAt: todayAgo(7),
    },
  ]

  return specs
    .map((spec) => buildOrder(spec, DEFAULT_PRICING))
    .sort((a, b) => b.createdAt - a.createdAt)
}
