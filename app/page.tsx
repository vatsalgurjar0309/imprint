import Link from 'next/link'
import {
  ArrowRight,
  BarChart3,
  Calculator,
  Check,
  Eye,
  FolderLock,
  Inbox,
  ListOrdered,
  QrCode,
  Search,
  Settings2,
  ShieldCheck,
  Timer,
} from 'lucide-react'
import { Logo } from '@/components/logo'
import { SiteHeader } from '@/components/site-header'
import { StatusBadge } from '@/components/status-badge'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const FEATURES = [
  {
    icon: QrCode,
    title: 'QR-Based Ordering',
    description:
      'Every shop gets a unique QR code. Customers scan it and land on the shop’s ordering page — no app, no account.',
  },
  {
    icon: Calculator,
    title: 'Automated Price Calculation',
    description:
      'Colour, sides, paper size, copies and page range are priced instantly using the shop’s own rates.',
  },
  {
    icon: Inbox,
    title: 'Centralized Order Management',
    description:
      'Every incoming document and its printing instructions arrive in one place instead of scattered chats.',
  },
  {
    icon: ListOrdered,
    title: 'Smart Printing Queue',
    description:
      'Accepted jobs move through a clear queue with machine assignment, priority and simple status updates.',
  },
  {
    icon: Search,
    title: 'Order Tracking',
    description:
      'Customers check the status of their order with their order ID and mobile number.',
  },
  {
    icon: Timer,
    title: 'Temporary Document Storage',
    description:
      'Shop-side files are deleted automatically after the shop’s retention window — 7 days by default.',
  },
  {
    icon: FolderLock,
    title: 'Customer Document Vault',
    description:
      'Customers can optionally save documents in their own private vault for future printing.',
  },
  {
    icon: BarChart3,
    title: 'Business Analytics',
    description:
      'A practical view of daily orders, monthly revenue, print volume and the most-used printing options.',
  },
]

const STEPS = [
  {
    title: 'Shopkeeper registers',
    description: 'Create the shop profile and set printing prices in a few minutes.',
  },
  {
    title: 'Shop receives a unique QR code',
    description: 'Download the QR or print the counter poster with one click.',
  },
  {
    title: 'Customer scans the QR code',
    description: 'The shop’s ordering page opens on any phone — nothing to install.',
  },
  {
    title: 'Customer uploads a document and selects printing requirements',
    description:
      'Colour, sides, paper size, copies and page range. The estimated price updates live.',
  },
  {
    title: 'Shopkeeper receives and manages the order',
    description:
      'Preview the document, accept or reject it, then move it through the printing queue.',
  },
  {
    title: 'Customer collects the completed prints',
    description: 'The shop marks the order ready, and the customer pays at the counter.',
  },
]

const PRIVACY_POINTS = [
  {
    icon: Eye,
    title: 'Temporary access',
    description:
      'A shop can view a customer’s document only for as long as it is needed to complete the order.',
  },
  {
    icon: Timer,
    title: 'Automatic deletion',
    description:
      'Shop-side copies are removed 1 to 7 days after completion — or immediately, if the shop chooses.',
  },
  {
    icon: FolderLock,
    title: 'A separate vault',
    description:
      'Documents a customer explicitly saves live in their own vault and never enter a shop’s records.',
  },
  {
    icon: Settings2,
    title: 'Clear retention window',
    description:
      'The retention period is a simple setting each shop controls and can change at any time.',
  },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main>
        {/* Hero */}
        <section className="bg-[#132542] text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-22">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-xs font-semibold tracking-wider text-brand-gold uppercase">
                <span className="size-1.5 rounded-full bg-brand-gold" aria-hidden="true" />
                Printing order management for photocopy shops
              </p>
              <h1 className="mt-5 text-4xl leading-[1.08] font-semibold tracking-tight text-balance text-white sm:text-5xl lg:text-[3.4rem]">
                Printing Orders.{' '}
                <span className="text-brand-gold">Simplified.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-pretty text-slate-300 sm:text-lg">
                Manage printing orders, organize your queue, calculate prices, and
                serve customers without the WhatsApp chaos.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-gold px-5 text-[15px] font-semibold text-brand-gold-foreground shadow-sm transition-colors hover:bg-brand-gold/90"
                >
                  Get Started
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="#how-it-works"
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-white/25 bg-white/6 px-5 text-[15px] font-medium text-white transition-colors hover:bg-white/12"
                >
                  See How It Works
                </Link>
              </div>
              <p className="mt-4 text-sm text-slate-300/80">
                No app for customers. No account needed to place an order.
              </p>
            </div>

            {/* Hero printer visual */}
            <div className="w-full" aria-label="imprint smart office printer">
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-white/6 p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)]">
                <img
                  src="/brand/hero-printer.png"
                  alt="Modern imprint office printer"
                  className="aspect-[3/2] w-full rounded-xl object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Quick 4-pillar highlight strip */}
        <section className="border-b border-border bg-card">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {[
              { icon: QrCode, label: 'QR-Based Ordering' },
              { icon: Calculator, label: 'Automated Price Calculation' },
              { icon: ListOrdered, label: 'Smart Printing Queue' },
              { icon: ShieldCheck, label: 'Secure & Private' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 px-4 py-5 sm:justify-center sm:px-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                  <item.icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-foreground">{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-16 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                Features
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
                Everything a print shop needs. Nothing it doesn’t.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                imprint replaces missing order slips and buried chat messages with a
                single, orderly workflow that both the counter and the customer can
                follow.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
                >
                  <div className="flex size-9 items-center justify-center rounded-lg bg-info-soft text-primary">
                    <feature.icon className="size-4.5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-semibold text-foreground">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Quick 4-pillar highlight strip */}
        <section className="border-b border-border bg-card">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {[
              { icon: QrCode, label: 'QR-Based Ordering' },
              { icon: Calculator, label: 'Automated Price Calculation' },
              { icon: ListOrdered, label: 'Smart Printing Queue' },
              { icon: ShieldCheck, label: 'Secure & Private' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 px-4 py-5 sm:justify-center sm:px-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                  <item.icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-foreground">{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="scroll-mt-16 border-y border-border bg-muted/60 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                How it works
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
                From QR scan to collected prints in six simple steps.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                The shopkeeper sets up once. After that, every order follows the same
                predictable path.
              </p>
            </div>

            <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="rounded-xl border border-border bg-card p-5"
                >
                  <span className="inline-flex size-7 items-center justify-center rounded-md bg-info-soft font-mono text-xs font-semibold text-primary">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="mt-4 text-sm leading-snug font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* For shop owners */}
        <section id="for-shops" className="scroll-mt-16 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
            <div>
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                For shop owners
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
                Your whole counter in one quiet dashboard.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                Incoming orders arrive ready to print — the document, the exact
                preferences and the price are already attached. Accept, queue and
                complete jobs in a few clicks, even during a rush.
              </p>
              <ul className="mt-6 flex flex-col gap-3">
                {[
                  'Accept or reject incoming orders in one tap',
                  'Preview every document before printing',
                  'Assign jobs to machines and spot urgent orders',
                  'Set your own rates — prices update automatically',
                  'Keep customer records and a simple order history',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    {item}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/dashboard"
                  className={cn(buttonVariants(), 'h-10 gap-2 px-4')}
                >
                  Open shop dashboard
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/shop/sharma-digital-press"
                  className={cn(buttonVariants({ variant: 'outline' }), 'h-10 px-4')}
                >
                  View customer ordering page
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card shadow-[0_16px_40px_-24px_rgba(31,35,40,0.25)]">
              <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Today at Sharma Digital Press
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Overview · Pune
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-2.5 py-1 text-xs font-medium text-success">
                  <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                  Open
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
                {[
                  ['New orders', '3'],
                  ['In queue', '4'],
                  ['Ready for pickup', '1'],
                  ['Today’s revenue', '₹228'],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-border bg-muted/40 px-3.5 py-3"
                  >
                    <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
                    <p className="tabular mt-1 text-lg font-semibold text-foreground">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-card px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono text-xs text-muted-foreground">PF-1046</span>
                    <span className="truncate text-sm font-medium text-foreground">
                      Physics_Lab_Manual.pdf
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      32 pages · Colour · Double
                    </span>
                    <StatusBadge status="new" />
                  </div>
                </div>
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-card px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono text-xs text-muted-foreground">PF-1045</span>
                    <span className="truncate text-sm font-medium text-foreground">
                      Monthly_Invoice_Set.pdf
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      12 pages · Colour · Single
                    </span>
                    <StatusBadge status="accepted" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick 4-pillar highlight strip */}
        <section className="border-b border-border bg-card">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {[
              { icon: QrCode, label: 'QR-Based Ordering' },
              { icon: Calculator, label: 'Automated Price Calculation' },
              { icon: ListOrdered, label: 'Smart Printing Queue' },
              { icon: ShieldCheck, label: 'Secure & Private' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 px-4 py-5 sm:justify-center sm:px-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                  <item.icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-foreground">{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Privacy */}
        <section className="border-y border-border bg-muted/60 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
            <div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-info-soft text-primary">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </div>
              <p className="mt-4 text-xs font-semibold tracking-wider text-primary uppercase">
                Privacy-first document management
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
                Documents are borrowed, not kept.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                Printing needs a document for minutes, not months. imprint is designed
                so shops get temporary access to the files they print, and customers
                decide what is saved for later.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {PRIVACY_POINTS.map((point) => (
                <div
                  key={point.title}
                  className="rounded-xl border border-border bg-card p-5"
                >
                  <point.icon className="size-4.5 text-primary" aria-hidden="true" />
                  <h3 className="mt-3 text-sm font-semibold text-foreground">
                    {point.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {point.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Quick 4-pillar highlight strip */}
        <section className="border-b border-border bg-card">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {[
              { icon: QrCode, label: 'QR-Based Ordering' },
              { icon: Calculator, label: 'Automated Price Calculation' },
              { icon: ListOrdered, label: 'Smart Printing Queue' },
              { icon: ShieldCheck, label: 'Secure & Private' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 px-4 py-5 sm:justify-center sm:px-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                  <item.icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-foreground">{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Closing CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="rounded-2xl border border-border bg-card px-6 py-10 text-center sm:px-12">
              <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
                Clear the WhatsApp backlog this week.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
                Set up your shop, print the QR poster, and start receiving organized
                printing orders at your counter.
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  href="/login"
                  className={cn(buttonVariants(), 'h-11 gap-2 px-5 text-[15px]')}
                >
                  Get Started
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/track"
                  className={cn(
                    buttonVariants({ variant: 'outline' }),
                    'h-11 px-5 text-[15px]',
                  )}
                >
                  Track an order
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Quick 4-pillar highlight strip */}
        <section className="border-b border-border bg-card">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {[
              { icon: QrCode, label: 'QR-Based Ordering' },
              { icon: Calculator, label: 'Automated Price Calculation' },
              { icon: ListOrdered, label: 'Smart Printing Queue' },
              { icon: ShieldCheck, label: 'Secure & Private' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 px-4 py-5 sm:justify-center sm:px-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                  <item.icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-foreground">{item.label}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-muted/50">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <Logo />
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
                QR-based printing order management for photocopy shops and their
                customers. Simple enough for a first-time customer. Powerful enough for
                a busy shop owner.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Product
              </p>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                <li>
                  <Link href="/#how-it-works" className="text-foreground hover:text-primary">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link href="/#features" className="text-foreground hover:text-primary">
                    Features
                  </Link>
                </li>
                <li>
                  <Link href="/#for-shops" className="text-foreground hover:text-primary">
                    For Shop Owners
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Try the prototype
              </p>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                <li>
                  <Link
                    href="/shop/sharma-digital-press"
                    className="text-foreground hover:text-primary"
                  >
                    Customer ordering page
                  </Link>
                </li>
                <li>
                  <Link href="/track" className="text-foreground hover:text-primary">
                    Track an order
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard" className="text-foreground hover:text-primary">
                    Shopkeeper dashboard
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
            <p>© 2026 imprint</p>
            <p>Frontend prototype · Demo data only</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
