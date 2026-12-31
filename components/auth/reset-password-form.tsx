'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'

export function ResetPasswordForm() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [hasSession, setHasSession] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    const supabase = createSupabaseBrowserClient()
    let mounted = true

    async function verify() {
      // Handle implicit hash tokens if Supabase redirect used hash fragments
      if (typeof window !== 'undefined' && window.location.hash.includes('access_token=')) {
        const hashParams = new URLSearchParams(window.location.hash.slice(1))
        const accessToken = hashParams.get('access_token')
        const refreshToken = hashParams.get('refresh_token')
        if (accessToken && refreshToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          window.history.replaceState(null, '', window.location.pathname)
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (mounted) {
        setHasSession(Boolean(user))
        setCheckingSession(false)
      }
    }

    verify()
    return () => {
      mounted = false
    }
  }, [])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      const supabase = createSupabaseBrowserClient()
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(updateError.message)
        setLoading(false)
        return
      }

      setSuccess(true)

      const res = await fetch('/api/auth/session-status', { cache: 'no-store' })
      if (res.ok) {
        const status = await res.json()
        window.setTimeout(() => {
          if (status.role === 'super_admin') {
            router.push('/admin')
          } else if (
            (status.role === 'shop_owner' || status.role === 'shop_staff') &&
            status.membership?.shopStatus === 'active'
          ) {
            router.push('/dashboard')
          } else {
            router.push('/login')
          }
          router.refresh()
        }, 1200)
      }
    } catch {
      setError('Unable to update password right now. Please try again.')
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
            href="/login"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Back to login
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-14">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(31,35,40,0.04)] sm:p-7">
          <div className="flex size-10 items-center justify-center rounded-lg bg-info-soft text-primary">
            <KeyRound className="size-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
            Set your imprint password
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Choose a strong password for your shop owner or administrator account.
          </p>

          {checkingSession ? (
            <p className="mt-6 rounded-lg bg-muted px-3.5 py-3 text-sm text-muted-foreground">
              Verifying your password setup link…
            </p>
          ) : !hasSession ? (
            <div className="mt-6 flex flex-col gap-4">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-danger-soft px-3.5 py-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  This password setup or reset link is invalid or has expired. Request a new
                  reset link from the login page or your administrator.
                </span>
              </div>
              <Link
                href="/login"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Return to login
              </Link>
            </div>
          ) : success ? (
            <div
              role="status"
              className="mt-6 flex items-start gap-2.5 rounded-lg border border-success/25 bg-success-soft px-3.5 py-3 text-sm font-medium text-success"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>Password saved successfully. Redirecting to your workspace…</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-danger-soft px-3.5 py-2.5 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-password" className="text-sm font-medium text-foreground">
                  New password
                </label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 8 characters"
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

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="confirm-password"
                  className="text-sm font-medium text-foreground"
                >
                  Confirm password
                </label>
                <Input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter your password"
                  className="h-10 bg-card"
                />
              </div>

              <Button type="submit" className="mt-1 h-10 w-full gap-2" disabled={loading}>
                {loading ? 'Saving password…' : 'Save password'}
                {!loading ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
              </Button>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
