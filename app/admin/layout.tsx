import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { requireSuperAdminPage } from '@/lib/auth/session'

export const metadata: Metadata = {
  title: 'Super Admin',
  description: 'Manage photocopy shops, owners, and platform operations.',
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const ctx = await requireSuperAdminPage()

  return (
    <AdminShell adminName={ctx.fullName} adminEmail={ctx.email}>
      {children}
    </AdminShell>
  )
}
