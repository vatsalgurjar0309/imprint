import Link from 'next/link'
import { BarChart3, CheckCircle2, IndianRupee, ShoppingBag, Store } from 'lucide-react'
import { StatCard } from '@/components/dashboard/stat-card'
import { PageHeader, Panel, PanelHeader } from '@/components/section'
import { requireSuperAdminPage } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { formatCurrency, formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export default async function AdminAnalyticsPage() {
  await requireSuperAdminPage()
  const admin = createSupabaseAdminClient()

  const [{ data: shops }, { data: routingOrders }, { data: legacyOrders }] = await Promise.all([
    admin
      .from('shops')
      .select('id, shop_code, name, status')
      .neq('status', 'deleted'),
    admin
      .from('order_routing_index')
      .select('order_number, shop_id, status, estimated_amount, created_at'),
    admin
      .from('orders')
      .select('order_number, shop_id, status, estimated_amount, final_amount, created_at'),
  ])

  const allShops = shops ?? []
  const mergedOrderMap = new Map<
    string,
    { shop_id: string; status: string; amount: number; created_at: string }
  >()
  for (const o of legacyOrders ?? []) {
    mergedOrderMap.set(o.order_number, {
      shop_id: o.shop_id,
      status: o.status,
      amount: Number(o.final_amount ?? o.estimated_amount),
      created_at: o.created_at,
    })
  }
  for (const o of routingOrders ?? []) {
    mergedOrderMap.set(o.order_number, {
      shop_id: o.shop_id,
      status: o.status,
      amount: Number(o.estimated_amount),
      created_at: o.created_at,
    })
  }
  const allOrders = Array.from(mergedOrderMap.values())

  const completedOrders = allOrders.filter((o) => o.status === 'completed')
  const totalRevenue = completedOrders.reduce((sum, o) => sum + o.amount, 0)

  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const todayStart = new Date(now)
  todayStart.setHours(0, 0, 0, 0)
  const startOfWindow = todayStart.getTime() - 6 * dayMs

  const dayBuckets = Array.from({ length: 7 }, (_, i) => {
    const start = startOfWindow + i * dayMs
    const end = start + dayMs
    const count = allOrders.filter((o) => {
      const ts = new Date(o.created_at).getTime()
      return ts >= start && ts < end
    }).length
    return { start, count }
  })
  const maxDayCount = Math.max(...dayBuckets.map((b) => b.count), 1)

  const shopMetrics = allShops
    .map((s) => {
      const sOrders = allOrders.filter((o) => o.shop_id === s.id)
      const sCompleted = sOrders.filter((o) => o.status === 'completed')
      const revenue = sCompleted.reduce((sum, o) => sum + o.amount, 0)
      return {
        ...s,
        totalOrders: sOrders.length,
        completedOrders: sCompleted.length,
        revenue,
      }
    })
    .sort((a, b) => b.totalOrders - a.totalOrders)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Platform Analytics"
        description="Live order volume, completion breakdown, and shop performance across PrintFlow."
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Active Tenants"
          value={String(allShops.filter((s) => s.status === 'active').length)}
          hint={`${allShops.length} total registered`}
          icon={Store}
          tone="blue"
        />
        <StatCard
          label="Platform Orders"
          value={String(allOrders.length)}
          hint="All time across all shops"
          icon={ShoppingBag}
          tone="slate"
        />
        <StatCard
          label="Completed Orders"
          value={String(completedOrders.length)}
          hint="Fulfilled across platform"
          icon={CheckCircle2}
          tone="green"
        />
        <StatCard
          label="Completed GMV"
          value={formatCurrency(totalRevenue)}
          hint="Total completed order value"
          icon={IndianRupee}
          tone="amber"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Platform Orders — Last 7 Days"
            description="Orders submitted across all active shops."
          />
          <div className="p-4 sm:p-5">
            <div className="grid grid-cols-7 gap-2">
              {dayBuckets.map((bucket, idx) => {
                const isToday = idx === dayBuckets.length - 1
                const heightPct =
                  bucket.count > 0
                    ? Math.max(Math.round((bucket.count / maxDayCount) * 100), 10)
                    : 0
                return (
                  <div key={bucket.start} className="flex flex-col items-center gap-1.5">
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
                        />
                      ) : (
                        <div className="h-0.5 w-full max-w-9 rounded-full bg-border" />
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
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
            title="Shop Volume Breakdown"
            description="Orders and revenue per registered shop."
          />
          {shopMetrics.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-muted-foreground">
              <BarChart3 className="mx-auto mb-2 size-5" aria-hidden="true" />
              No shop metrics available yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium sm:pl-5">Shop</th>
                    <th className="px-3 py-2.5 text-right font-medium">Orders</th>
                    <th className="px-3 py-2.5 text-right font-medium">Completed</th>
                    <th className="px-4 py-2.5 text-right font-medium sm:pr-5">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {shopMetrics.map((shop) => (
                    <tr key={shop.id}>
                      <td className="px-4 py-2.5 sm:pl-5">
                        <Link
                          href={`/admin/shops/${shop.id}`}
                          className="font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {shop.name}
                        </Link>
                        <p className="font-mono text-xs text-muted-foreground">
                          {shop.shop_code}
                        </p>
                      </td>
                      <td className="tabular px-3 py-2.5 text-right">{shop.totalOrders}</td>
                      <td className="tabular px-3 py-2.5 text-right">{shop.completedOrders}</td>
                      <td className="tabular px-4 py-2.5 text-right font-medium sm:pr-5">
                        {formatCurrency(shop.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
