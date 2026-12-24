import Link from 'next/link'
import { cn } from '@/lib/utils'

export function LogoMark({
  className,
  inverted = false,
}: {
  className?: string
  inverted?: boolean
}) {
  return (
    <span
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-[0_1px_2px_rgba(20,28,43,0.08)]',
        inverted ? 'ring-1 ring-white/20' : 'border border-border',
        className,
      )}
    >
      <img
        src="/brand/logo-mark.png"
        alt="imprint logo"
        className="size-full object-contain"
      />
    </span>
  )
}

export function Logo({
  className,
  href = '/',
  inverted = false,
}: {
  className?: string
  href?: string
  inverted?: boolean
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
      aria-label="imprint home"
    >
      {inverted ? (
        <>
          <LogoMark inverted />
          <span className="text-[18px] font-semibold tracking-tight text-white">
            imprint
          </span>
        </>
      ) : (
        <img
          src="/brand/logo-full.png"
          alt="imprint"
          className="h-7 w-auto object-contain sm:h-8"
        />
      )}
    </Link>
  )
}
