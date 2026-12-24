import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type StatTone = 'blue' | 'slate' | 'green' | 'amber' | 'red'

const TONE_CLASSES: Record<StatTone, string> = {
  blue: 'bg-info-soft text-[#1e4b8f]',
  slate: 'bg-secondary text-primary',
  green: 'bg-success-soft text-success',
  amber: 'bg-warning-soft text-warning',
  red: 'bg-danger-soft text-destructive',
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  highlight,
  tone,
  valueClassName,
}: {
  label: string
  value: string
  hint: string
  icon: LucideIcon
  highlight?: boolean
  tone?: StatTone
  valueClassName?: string
}) {
  const iconTone = tone
    ? TONE_CLASSES[tone]
    : highlight
      ? TONE_CLASSES.blue
      : TONE_CLASSES.slate

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(20,28,43,0.04)]">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            iconTone,
          )}
        >
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <p
            className={cn(
              'tabular mt-0.5 text-2xl leading-tight font-semibold tracking-tight text-foreground',
              valueClassName,
            )}
          >
            {value}
          </p>
        </div>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  )
}
