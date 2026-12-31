import Link from 'next/link'
import {
  Activity,
  Ban,
  CheckCircle2,
  Clock,
  PlusCircle,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react'
import { StatCard } from '@/components/dashboard/stat-card'
import { EmptyState, PageHeader, Panel, PanelHeader } from '@/components/section'
import { buttonVariants } from '@/components/ui/button'
import { requireSuperAdminPage } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { formatDate, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

export default async function AdminOverviewPage() {
  await requireSuperAdminPage()
  const admin = createSupabaseAdminClient()

  const [
    { data: shops },
    { data: routingOrders },
    { data: legacyOrders },
    { count: customerCount },
    { data: auditLogs },
  ] = await Promise.all([
    admin
      .from('shops')
      .select('id, shop_code, name, slug, city, state, status, created_at')
      .neq('status', 'deleted')
      .order('created_at', { ascending: false }),
    admin.from('order_routing_index').select('order_number, status'),
    admin.from('orders').select('order_number, status'),
    admin.from('customers').select('id', { count: 'exact', head: true }),
    admin
      .from('admin_audit_logs')
      .select('id, action, target_type, details, created_at')
      .order('created_at', { ascending: false })
      .limit(8),
  ])

  const allShops = shops ?? []
  const orderStatusMap = new Map<string, string>()
  for (const o of legacyOrders ?? []) orderStatusMap.set(o.order_number, o.status)
  for (const o of routingOrders ?? []) orderStatusMap.set(o.order_number, o.status)
  const allOrders = Array.from(orderStatusMap.values())

  const totalShops = allShops.length
  const activeShops = allShops.filter((s) => s.status === 'active').length
  const suspendedShops = allShops.filter((s) => s.status === 'suspended').length
  const totalOrders = allOrders.length
  const processingOrders = allOrders.filter((st) =>
    ['new', 'accepted', 'printing', 'ready'].includes(st),
  ).length
  const completedOrders = allOrders.filter((st) => st === 'completed').length

  const recentShops = allShops.slice(0, 6)
  const recentActivity = auditLogs ?? []

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Platform Overview"
        description="Live multi-tenant summary across all registered photocopy shops and orders."
        actions={
          <Link
            href="/admin/shops/new"
            className={cn(buttonVariants(), 'h-9 gap-1.5 px-3.5')}
          >
            <PlusCircle className="size-4" aria-hidden="true" />
            Add New Shop
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard
          label="Total Registered Shops"
          value={String(totalShops)}
          hint={`${activeShops} active · ${suspendedShops} suspended`}
          icon={Store}
          tone="blue"
        />
        <StatCard
          label="Active Shops"
          value={String(activeShops)}
          hint="Accepting and processing orders"
          icon={CheckCircle2}
          tone="green"
        />
        <StatCard
          label="Suspended Shops"
          value={String(suspendedShops)}
          hint="Temporarily paused tenants"
          icon={Ban}
          tone="red"
        />
        <StatCard
          label="Total Platform Orders"
          value={String(totalOrders)}
          hint={`${processingOrders} currently processing`}
          icon={ShoppingBag}
          tone="slate"
        />
        <StatCard
          label="Completed Orders"
          value={String(completedOrders)}
          hint={`${processingOrders} active in queue`}
          icon={Clock}
          tone="green"
        />
        <StatCard
          label="Registered Customers"
          value={String(customerCount ?? 0)}
          hint="Unique customer records"
          icon={Users}
          tone="amber"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Recent Shop Registrations"
            description="Latest shops onboarded onto imprint."
            actions={
              <Link
                href="/admin/shops"
                className="text-xs font-medium text-primary hover:underline"
              >
                View all
              </Link>
            }
          />
          {recentShops.length === 0 ? (
            <EmptyState
              icon={<Store className="size-5" aria-hidden="true" />}
              title="No shops registered yet"
              description="Add your first photocopy shop to generate its QR ordering page and owner login."
              action={
                <Link
                  href="/admin/shops/new"
                  className={cn(buttonVariants(), 'h-9 px-3.5')}
                >
                  Add New Shop
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {recentShops.map((shop) => (
                <li
                  key={shop.id}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {shop.shop_code}
                      </span>
                      <Link
                        href={`/admin/shops/${shop.id}`}
                        className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {shop.name}
                      </Link>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {shop.city}, {shop.state} · Registered{' '}
                      {formatDate(new Date(shop.created_at).getTime())}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-medium',
                      shop.status === 'active'
                        ? 'border-success/25 bg-success-soft text-success'
                        : 'border-destructive/20 bg-danger-soft text-destructive',
                    )}
                  >
                    {shop.status === 'active' ? 'Active' : 'Suspended'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Recent Platform Activity"
            description="Audited administrative actions across the platform."
            actions={
              <Link
                href="/admin/settings"
                className="text-xs font-medium text-primary hover:underline"
              >
                Audit log
              </Link>
            }
          />
          {recentActivity.length === 0 ? (
            <EmptyState
              icon={<Activity className="size-5" aria-hidden="true" />}
              title="No administrative activity yet"
              description="Shop creation, status changes, and owner password resets are recorded here."
            />
          ) : (
            <ul className="divide-y divide-border">
              {recentActivity.map((log) => {
                const details = (log.details ?? {}) as Record<string, unknown>
                const label =
                  typeof details.shop_name === 'string'
                    ? details.shop_name
                    : typeof details.owner_email === 'string'
                      ? details.owner_email
                      : log.target_type
                return (
                  <li key={log.id} className="px-4 py-3.5 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-foreground">
                        {log.action}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(new Date(log.created_at).getTime())}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{label}</p>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
