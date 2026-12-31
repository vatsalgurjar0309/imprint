import { ShieldCheck } from 'lucide-react'
import { AdminAccountsPanel } from '@/components/admin/admin-accounts-panel'
import { PageHeader, Panel, PanelHeader } from '@/components/section'
import { requireSuperAdminPage } from '@/lib/auth/session'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { formatDateTime } from '@/lib/format'

export default async function AdminSettingsPage() {
  const ctx = await requireSuperAdminPage()
  const admin = createSupabaseAdminClient()

  const [{ data: logs }, { data: adminProfiles }] = await Promise.all([
    admin
      .from('admin_audit_logs')
      .select('id, actor_user_id, action, target_type, target_id, details, created_at')
      .order('created_at', { ascending: false })
      .limit(50),
    admin
      .from('profiles')
      .select('id, email, full_name, created_at')
      .eq('role', 'super_admin')
      .order('created_at', { ascending: true }),
  ])

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Platform Settings & Audit Logs"
        description="Super Administrator identity and immutable security audit trail."
      />

      <Panel>
        <PanelHeader
          title="Administrator Session"
          description="Elevated platform privileges enforced via Supabase Auth and database RLS."
        />
        <div className="flex items-start gap-3 p-4 sm:p-5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">{ctx.fullName}</p>
            <p className="text-xs text-muted-foreground">{ctx.email}</p>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              Role: {ctx.role} · ID: {ctx.userId}
            </p>
          </div>
        </div>
      </Panel>

      <AdminAccountsPanel
        initialAdmins={(adminProfiles ?? []).map((p) => ({
          id: p.id,
          email: p.email ?? '',
          fullName: p.full_name ?? '',
          createdAt: p.created_at,
        }))}
        currentUserId={ctx.userId}
      />

      <Panel>
        <PanelHeader
          title="Admin Audit Log"
          description="Records shop creation, suspension, reactivation, deletions, and password resets."
        />
        {(logs ?? []).length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            No administrative audit events recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium sm:pl-5">Action</th>
                  <th className="px-3 py-2.5 font-medium">Target</th>
                  <th className="px-3 py-2.5 font-medium">Details</th>
                  <th className="px-4 py-2.5 text-right font-medium sm:pr-5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(logs ?? []).map((log) => (
                  <tr key={log.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2.5 font-mono text-xs font-medium text-foreground sm:pl-5">
                      {log.action}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">
                      {log.target_type}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5 font-mono text-xs text-muted-foreground">
                      {JSON.stringify(log.details)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs whitespace-nowrap text-muted-foreground sm:pr-5">
                      {formatDateTime(new Date(log.created_at).getTime())}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
