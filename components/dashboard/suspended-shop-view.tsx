'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, LogOut } from 'lucide-react'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'

export function SuspendedShopView({ shopName }: { shopName: string }) {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    try {
      const supabase = createSupabaseBrowserClient()
      await supabase.auth.signOut()
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      router.push('/login?reason=shop_suspended')
      router.refresh()
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={signingOut}
            onClick={handleSignOut}
            className="gap-1.5"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-xl border border-destructive/25 bg-card p-7 text-center shadow-[0_1px_2px_rgba(31,35,40,0.04)]">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-danger-soft text-destructive">
            <Ban className="size-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
            Shop Access Suspended
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">{shopName}</span> is currently
            suspended by the platform administrator. New customer orders and shop dashboard
            operations are temporarily paused while your historical records remain safely
            preserved.
          </p>
          <Button
            type="button"
            className="mt-6 h-10 w-full gap-2"
            disabled={signingOut}
            onClick={handleSignOut}
          >
            <LogOut className="size-4" aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out and return to login'}
          </Button>
        </div>
      </main>
    </div>
  )
}
