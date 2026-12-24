'use client'

import {
  BarChart3,
  CalendarDays,
  IndianRupee,
  Inbox,
  Layers,
} from 'lucide-react'
import { StatCard } from '@/components/dashboard/stat-card'
import { useStore } from '@/components/store-provider'
import { PageHeader, Panel, PanelHeader } from '@/components/section'
import { formatCurrency, formatShortDate, startOfDay } from '@/lib/format'
import { cn } from '@/lib/utils'

const MIX_TYPES = [
  { key: 'bw-single', label: 'Black & White · Single-sided', color: 'bw', sides: 'single' },
  { key: 'bw-double', label: 'Black & White · Double-sided', color: 'bw', sides: 'double' },
  { key: 'color-single', label: 'Colour · Single-sided', color: 'color', sides: 'single' },
  { key: 'color-double', label: 'Colour · Double-sided', color: 'color', sides: 'double' },
] as const

export function Analytics() {
  const { orders, shop, now } = useStore()

  const todayStart = startOfDay(now)
  const weekStartDate = new Date(now)
  weekStartDate.setDate(weekStartDate.getDate() - 6)
  weekStartDate.setHours(0, 0, 0, 0)
  const weekStart = weekStartDate.getTime()

  const monthStartDate = new Date(now)
  monthStartDate.setDate(1)
  monthStartDate.setHours(0, 0, 0, 0)
  const monthStart = monthStartDate.getTime()

  const todayOrders = orders.filter((order) => order.createdAt >= todayStart).length
  const weekOrders = orders.filter((order) => order.createdAt >= weekStart).length

  const completedThisMonth = orders.filter(
    (order) =>
      order.status === 'completed' &&
      order.completedAt !== undefined &&
      order.completedAt >= monthStart,
  )
  const monthlyRevenue = completedThisMonth.reduce((total, order) => total + order.amount, 0)
  const pagesThisMonth = completedThisMonth.reduce(
    (total, order) => total + order.preferences.selectedPages * order.preferences.copies,
    0,
  )

  const day = 24 * 60 * 60 * 1000
  const dayBuckets = Array.from({ length: 7 }, (_, index) => {
    const start = weekStart + index * day
    const end = start + day
    return {
      start,
      count: orders.filter((order) => order.createdAt >= start && order.createdAt < end).length,
    }
  })
  const maxDayCount = Math.max(...dayBuckets.map((bucket) => bucket.count), 1)

  const mixCounts = MIX_TYPES.map((type) => ({
    ...type,
    count: orders.filter(
      (order) =>
        order.status !== 'rejected' &&
        order.preferences.color === type.color &&
        order.preferences.sides === type.sides,
    ).length,
  }))
  const mixTotal = mixCounts.reduce((total, item) => total + item.count, 0)
  const mostUsed = mixCounts.reduce(
    (best, item) => (item.count > best.count ? item : best),
    mixCounts[0],
  )

  const completedCount = orders.filter((order) => order.status === 'completed').length
  const rejectedCount = orders.filter((order) => order.status === 'rejected').length
  const outcomeTotal = completedCount + rejectedCount
  const completedPct = outcomeTotal > 0 ? Math.round((completedCount / outcomeTotal) * 100) : 0
  const rejectedPct = outcomeTotal > 0 ? 100 - completedPct : 0

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Analytics"
        description={`A practical view of orders, revenue and printing volume for ${shop.name}.`}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Today's Orders"
          value={String(todayOrders)}
          hint="Orders placed today"
          icon={CalendarDays}
          tone="blue"
        />
        <StatCard
          label="Orders This Week"
          value={String(weekOrders)}
          hint="Last 7 days, including today"
          icon={Inbox}
          tone="slate"
        />
        <StatCard
          label="Monthly Revenue"
          value={formatCurrency(monthlyRevenue)}
          hint="From orders completed this month"
          icon={IndianRupee}
          tone="amber"
        />
        <StatCard
          label="Printing Volume"
          value={`${pagesThisMonth.toLocaleString('en-IN')} pages`}
          hint="Printed on completed orders this month"
          icon={Layers}
          tone="green"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Orders — last 7 days"
            description="Number of orders placed each day."
          />
          <div className="p-4 sm:p-5">
            <div
              className="grid grid-cols-7 gap-1.5 sm:gap-3"
              role="img"
              aria-label="Bar chart showing orders placed per day over the last 7 days"
            >
              {dayBuckets.map((bucket, index) => {
                const isToday = index === dayBuckets.length - 1
                const heightPct =
                  bucket.count > 0
                    ? Math.max(Math.round((bucket.count / maxDayCount) * 100), 10)
                    : 0
                return (
                  <div key={bucket.start} className="flex flex-col items-center justify-end gap-1.5">
                    <span className="tabular text-xs font-medium text-foreground">
                      {bucket.count}
                    </span>
                    <div className="flex h-32 w-full items-end justify-center">
                      {bucket.count > 0 ? (
                        <div
                          className={cn(
                            'w-full max-w-9 rounded-t-md',
                            isToday ? 'bg-primary' : 'bg-primary/55',
                          )}
                          style={{ height: `${heightPct}%` }}
                          aria-hidden="true"
                        />
                      ) : (
                        <div
                          className="h-0.5 w-full max-w-9 rounded-full bg-border"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span
                      className={cn(
                        'text-[11px] whitespace-nowrap',
                        isToday ? 'font-medium text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {isToday ? 'Today' : formatShortDate(bucket.start)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Completed vs rejected"
            description="How orders have ended across all time."
          />
          <div className="p-4 sm:p-5">
            {outcomeTotal === 0 ? (
              <p className="text-sm text-muted-foreground">No completed orders yet.</p>
            ) : (
              <>
                <div className="flex items-start gap-8">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Completed</p>
                    <p className="tabular mt-1 text-2xl font-semibold text-success">
                      {completedCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Rejected</p>
                    <p className="tabular mt-1 text-2xl font-semibold text-destructive">
                      {rejectedCount}
                    </p>
                  </div>
                </div>

                <div
                  className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={`${completedCount} completed orders and ${rejectedCount} rejected orders`}
                >
                  {completedPct > 0 ? (
                    <div
                      className="h-full bg-success"
                      style={{ width: `${completedPct}%` }}
                      aria-hidden="true"
                    />
                  ) : null}
                  {rejectedPct > 0 ? (
                    <div
                      className="h-full bg-destructive"
                      style={{ width: `${rejectedPct}%` }}
                      aria-hidden="true"
                    />
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-success" aria-hidden="true" />
                    Completed {completedPct}%
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-destructive" aria-hidden="true" />
                    Rejected {rejectedPct}%
                  </span>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  Cancelled or rejected orders are not counted as printing volume or revenue.
                </p>
              </>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-2">
          <PanelHeader
            title="Printing mix"
            description="Which printing options customers choose most often."
            actions={
              mixTotal > 0 && mostUsed.count > 0 ? (
                <span className="inline-flex h-7 items-center rounded-full border border-primary/20 bg-info-soft px-3 text-xs font-medium text-accent-foreground">
                  Most used: {mostUsed.label}
                </span>
              ) : undefined
            }
          />
          <div className="p-4 sm:p-5">
            {mixTotal === 0 ? (
              <p className="text-sm text-muted-foreground">No printing data yet.</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {mixCounts.map((item) => {
                  const pct = mixTotal > 0 ? Math.round((item.count / mixTotal) * 100) : 0
                  return (
                    <li key={item.key}>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-sm text-foreground">{item.label}</span>
                        <span className="tabular shrink-0 text-xs text-muted-foreground">
                          {item.count} {item.count === 1 ? 'order' : 'orders'} · {pct}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            item.key === mostUsed.key && item.count > 0
                              ? 'bg-primary'
                              : 'bg-primary/45',
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Panel>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <BarChart3 className="size-3.5" aria-hidden="true" />
        Figures are calculated from the demo orders in this browser session.
      </p>
    </div>
  )
}
