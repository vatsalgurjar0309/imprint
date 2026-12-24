import Link from 'next/link'
import { Logo } from '@/components/logo'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-7 text-center">
          <p className="font-mono text-xs font-medium tracking-wider text-primary uppercase">
            404
          </p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-foreground">
            We couldn&apos;t find that page
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            The shop link or page you opened doesn&apos;t exist. Check the QR code or link
            and try again.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link href="/" className={cn(buttonVariants(), 'h-10 px-4')}>
              Back to home
            </Link>
            <Link
              href="/shop/sharma-digital-press"
              className={cn(buttonVariants({ variant: 'outline' }), 'h-10 px-4')}
            >
              Open demo shop page
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
