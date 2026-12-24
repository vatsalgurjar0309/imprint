import { cn } from '@/lib/utils'
import type { OrderStatus, PaymentStatus, Priority } from '@/lib/types'

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'New order',
  accepted: 'Accepted',
  printing: 'Printing',
  ready: 'Ready for pickup',
  completed: 'Completed',
  rejected: 'Rejected',
}

const STATUS_STYLES: Record<OrderStatus, string> = {
  new: 'bg-warning-soft text-warning border-warning/25',
  accepted: 'bg-info-soft text-[#1e4b8f] border-[#1e4b8f]/20',
  printing: 'bg-info-soft text-[#1e4b8f] border-[#1e4b8f]/25',
  ready: 'bg-success-soft text-success border-success/25',
  completed: 'bg-success-soft text-success border-success/25',
  rejected: 'bg-danger-soft text-destructive border-destructive/20',
}

const STATUS_DOT: Record<OrderStatus, string> = {
  new: 'bg-warning',
  accepted: 'bg-[#2563eb]',
  printing: 'bg-[#1e4b8f]',
  ready: 'bg-success',
  completed: 'bg-success',
  rejected: 'bg-destructive',
}

export function StatusBadge({
  status,
  className,
}: {
  status: OrderStatus
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap',
        STATUS_STYLES[status],
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', STATUS_DOT[status])} aria-hidden="true" />
      {ORDER_STATUS_LABEL[status]}
    </span>
  )
}

export function PaymentBadge({
  payment,
  className,
}: {
  payment: PaymentStatus
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit items-center rounded-full border px-2.5 text-xs font-medium whitespace-nowrap',
        payment === 'paid'
          ? 'border-success/25 bg-success-soft text-success'
          : 'border-warning/25 bg-warning-soft text-warning',
        className,
      )}
    >
      {payment === 'paid' ? 'Paid' : 'Unpaid'}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  if (priority !== 'urgent') return null
  return (
    <span className="inline-flex h-6 w-fit items-center rounded-full border border-destructive/20 bg-danger-soft px-2.5 text-xs font-medium whitespace-nowrap text-destructive">
      Urgent
    </span>
  )
}
