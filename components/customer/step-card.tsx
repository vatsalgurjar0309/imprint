import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export type StepState = 'complete' | 'current' | 'upcoming'

export function StepCard({
  step,
  title,
  description,
  state,
  children,
}: {
  step: number
  title: string
  description?: string
  state: StepState
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(31,35,40,0.04)]">
      <div className="flex items-start gap-3 border-b border-border px-4 py-4 sm:px-5">
        <span
          className={cn(
            'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
            state === 'complete' && 'bg-success text-success-foreground',
            state === 'current' && 'bg-primary text-primary-foreground',
            state === 'upcoming' && 'bg-secondary text-muted-foreground',
          )}
          aria-hidden="true"
        >
          {state === 'complete' ? <Check className="size-3.5" /> : step}
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] leading-snug font-semibold text-foreground">
            <span className="sr-only">Step {step}: </span>
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}
