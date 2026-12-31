'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Mail, Store } from 'lucide-react'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'

const REASON_MESSAGES: Record<string, { type: 'error' | 'info'; text: string }> = {
  auth_required: {
    type: 'info',
    text: 'Please sign in to access that workspace.',
  },
  unauthorized: {
    type: 'error',
    text: 'Your account does not have permission to access that section.',
  },
  session_expired: {
    type: 'error',
    text: 'Your session expired or the link is no longer valid. Please sign in again.',
  },
  shop_suspended: {
    type: 'error',
    text: 'Your shop is currently suspended. Contact the imprint administrator.',
  },
  no_shop: {
    type: 'error',
    text: 'No active shop membership is linked to this account.',
  },
  logged_out: {
    type: 'info',
    text: 'You have been signed out.',
  },
}

function mapSupabaseLoginError(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email address or password. Please verify your credentials and try again.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address has not been confirmed yet. Check your inbox or contact the administrator.'
  }
  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Too many login attempts. Please wait a moment and try again.'
  }
  if (lower.includes('fetch') || lower.includes('network')) {
    return 'Unable to connect to the authentication server. Check your internet connection.'
  }
  return message
}

export function LoginForm({
  nextPath,
  reason,
}: {
  nextPath?: string
  reason?: string
}) {
  const router = useRouter()
  const [mode, setMode] = useState<'login' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resetSent, setResetSent] = useState(false)

  const banner = !error && reason ? REASON_MESSAGES[reason] : undefined

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !password) {
      setError('Enter both your email address and password.')
      return
    }

    setLoading(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })

      if (signInError) {
        setError(mapSupabaseLoginError(signInError.message))
        setLoading(false)
        return
      }

      const statusRes = await fetch('/api/auth/session-status', { cache: 'no-store' })
      if (!statusRes.ok) {
        await supabase.auth.signOut()
        setError('Unable to verify your account permissions. Please try again.')
        setLoading(false)
        return
      }

      const session = await statusRes.json()

      if (session.role === 'super_admin') {
        const destination =
          nextPath && nextPath.startsWith('/admin') ? nextPath : '/admin'
        router.push(destination)
        router.refresh()
        return
      }

      if (session.role === 'shop_owner' || session.role === 'shop_staff') {
        if (!session.membership || session.membership.shopStatus === 'deleted') {
          await supabase.auth.signOut()
          setError(
            'No active shop is assigned to this account. Contact the platform administrator.',
          )
          setLoading(false)
          return
        }

        if (session.membership.shopStatus === 'suspended') {
          await supabase.auth.signOut()
          setError(
            `Your shop (${session.membership.shopName}) is currently suspended. Contact the platform administrator to reactivate it.`,
          )
          setLoading(false)
          return
        }

        const destination =
          nextPath &&
          (nextPath.startsWith('/dashboard') || nextPath.startsWith('/owner'))
            ? nextPath.replace(/^\/owner/, '/dashboard')
            : '/dashboard'
        router.push(destination)
        router.refresh()
        return
      }

      await supabase.auth.signOut()
      setError(
        'This sign-in page is for shop owners and platform administrators. Customers can order directly via a shop QR page.',
      )
      setLoading(false)
    } catch {
      setError(
        'Network or configuration error while signing in. Check your connection and Supabase setup.',
      )
      setLoading(false)
    }
  }

  async function handleForgotPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setResetSent(false)

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) {
      setError('Enter your registered email address first.')
      return
    }

    setLoading(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const redirectTo = `${window.location.origin}/auth/callback?next=/auth/reset-password`
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      })

      if (resetError) {
        setError(mapSupabaseLoginError(resetError.message))
      } else {
        setResetSent(true)
      }
    } catch {
      setError('Unable to send password reset email right now.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Link
            href="/"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-14">
        <div className="w-full max-w-md">
          <div className="rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(31,35,40,0.04)] sm:p-7">
            <div className="flex size-10 items-center justify-center rounded-lg bg-info-soft text-primary">
              {mode === 'login' ? (
                <Store className="size-5" aria-hidden="true" />
              ) : (
                <Mail className="size-5" aria-hidden="true" />
              )}
            </div>

            <h1 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
              {mode === 'login' ? 'Sign in to imprint' : 'Reset your password'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {mode === 'login'
                ? 'Access your shop dashboard or platform administration console.'
                : 'Enter your account email and we will send a secure password reset link.'}
            </p>

            {banner ? (
              <div
                role={banner.type === 'error' ? 'alert' : 'status'}
                className={
                  banner.type === 'error'
                    ? 'mt-4 flex items-start gap-2 rounded-lg border border-destructive/20 bg-danger-soft px-3.5 py-2.5 text-sm text-destructive'
                    : 'mt-4 flex items-start gap-2 rounded-lg border border-primary/20 bg-info-soft px-3.5 py-2.5 text-sm text-accent-foreground'
                }
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{banner.text}</span>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/20 bg-danger-soft px-3.5 py-2.5 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            {resetSent ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-success/25 bg-success-soft px-3.5 py-2.5 text-sm text-success"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  If an account exists for {email.trim()}, a password reset link has been
                  sent.
                </span>
              </div>
            ) : null}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="mt-6 flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="login-email"
                    className="text-sm font-medium text-foreground"
                  >
                    Email address
                  </label>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="owner@yourshop.in"
                    className="h-10 bg-card"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="text-sm font-medium text-foreground"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot')
                        setError('')
                        setResetSent(false)
                      }}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter your password"
                      className="h-10 bg-card pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <Button type="submit" className="mt-1 h-10 w-full gap-2" disabled={loading}>
                  {loading ? 'Signing in…' : 'Sign in'}
                  {!loading ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleForgotPassword} className="mt-6 flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="reset-email"
                    className="text-sm font-medium text-foreground"
                  >
                    Registered email address
                  </label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="owner@yourshop.in"
                    className="h-10 bg-card"
                  />
                </div>
                <Button type="submit" className="h-10 w-full gap-2" disabled={loading}>
                  {loading ? 'Sending reset link…' : 'Send reset link'}
                  {!loading ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-9 w-full"
                  onClick={() => {
                    setMode('login')
                    setError('')
                    setResetSent(false)
                  }}
                >
                  Back to sign in
                </Button>
              </form>
            )}
          </div>

          <div className="mt-5 flex flex-col items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3.5 text-sm sm:flex-row">
            <span className="text-muted-foreground">Want to track an existing order?</span>
            <Link
              href="/track"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-secondary/60"
            >
              Track order
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
