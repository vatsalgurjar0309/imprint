import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/auth/login-form'
import { getServerAuthContext } from '@/lib/auth/session'

export const metadata: Metadata = {
  title: 'Login',
  description: 'Sign in to your imprint shop dashboard or admin console.',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>
}) {
  const { next, reason } = await searchParams
  const ctx = await getServerAuthContext()

  if (ctx && !reason) {
    if (ctx.role === 'super_admin') {
      redirect('/admin')
    }
    if (
      (ctx.role === 'shop_owner' || ctx.role === 'shop_staff') &&
      ctx.membership?.shop.status === 'active'
    ) {
      redirect('/dashboard')
    }
  }

  return (
    <LoginForm
      nextPath={typeof next === 'string' ? next : undefined}
      reason={typeof reason === 'string' ? reason : undefined}
    />
  )
}
