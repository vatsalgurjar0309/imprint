import { Check, XCircle } from 'lucide-react'
import { formatDateTime } from '@/lib/format'
import type { Order, OrderStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const STAGES = [
  { label: 'Submitted', description: 'Order received by the shop' },
  { label: 'Accepted', description: 'The shop accepted your job' },
  { label: 'Printing', description: 'Your pages are being printed' },
  { label: 'Ready for pickup', description: 'Collect and pay at the counter' },
  { label: 'Completed', description: 'Order handed over' },
]

const RANK: Record<Exclude<OrderStatus, 'rejected'>, number> = {
  new: 0,
  accepted: 1,
  printing: 2,
  ready: 3,
  completed: 4,
}

function stageTimestamp(order: Order, index: number): number | undefined {
  if (index === 0) return order.createdAt
  if (index === 1) return order.acceptedAt
  if (index === 4) return order.completedAt
  return undefined
}

export function OrderTimeline({
  order,
  className,
}: {
  order: Order
  className?: string
}) {
  if (order.status === 'rejected') {
    return (
      <div
        className={cn(
          'flex items-start gap-3 rounded-lg border border-destructive/20 bg-danger-soft p-4',
          className,
        )}
      >
        <XCircle className="mt-0.5 size-4.5 shrink-0 text-destructive" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-destructive">Order rejected</p>
          <p className="mt-1 text-sm leading-relaxed text-foreground">
            {order.rejectionReason ?? 'The shop could not accept this order.'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {order.rejectedAt ? formatDateTime(order.rejectedAt) : ''}
          </p>
        </div>
      </div>
    )
  }

  const current = RANK[order.status]

  return (
    <ol
      aria-label="Order progress"
      className={cn('flex flex-col', className)}
    >
      {STAGES.map((stage, index) => {
        const done = index < current
        const isCurrent = index === current
        const last = index === STAGES.length - 1
        const timestamp = stageTimestamp(order, index)

        return (
          <li key={stage.label} className="flex gap-3" aria-current={isCurrent ? 'step' : undefined}>
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full',
                  done && 'bg-success text-success-foreground',
                  isCurrent &&
                    (order.status === 'completed'
                      ? 'bg-success text-success-foreground'
                      : 'bg-primary text-primary-foreground'),
                  !done && !isCurrent && 'border border-border bg-card',
                )}
                aria-hidden="true"
              >
                {done || (isCurrent && order.status === 'completed') ? (
                  <Check className="size-3.5" />
                ) : isCurrent ? (
                  <span className="size-2 rounded-full bg-primary-foreground" />
                ) : null}
              </span>
              {!last ? (
                <span
                  className={cn(
                    'my-1 w-px flex-1',
                    index < current ? 'bg-success/40' : 'bg-border',
                  )}
                  aria-hidden="true"
                />
              ) : null}
            </div>
            <div className={cn('min-w-0', last ? 'pb-0' : 'pb-4')}>
              <p
                className={cn(
                  'text-sm font-medium',
                  done || isCurrent ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {stage.label}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {stage.description}
              </p>
              {timestamp ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDateTime(timestamp)}
                </p>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
