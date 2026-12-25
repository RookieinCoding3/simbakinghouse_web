import { cn } from '@/lib/utils/cn'
import { groupOf, type AdminOrder } from '@/lib/admin/normalizeOrder'

const GROUP_LABEL = { pending: 'Pending', preparing: 'Paid · Preparing', ready: 'Ready', completed: 'Completed', cancelled: 'Cancelled' } as const
const GROUP_STYLE = {
  pending: 'bg-clay text-paper',
  preparing: 'bg-emerald-100 text-emerald-900',
  ready: 'bg-sky-100 text-sky-900',
  completed: 'bg-sand text-muted',
  cancelled: 'bg-sand text-muted line-through',
} as const

export function StatusChip({ order }: { order: AdminOrder }) {
  const g = groupOf(order.status)
  return (
    <span className={cn('text-[10px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded', g ? GROUP_STYLE[g] : 'border border-clay text-clay')} data-testid="status-chip">
      {g ? GROUP_LABEL[g] : order.rawStatus || 'no status'}
    </span>
  )
}

/** Payment, for orders still waiting on it. */
export function PaymentChip({ order }: { order: AdminOrder }) {
  if (order.paymentStatus === 'verified') return <span className="text-[10px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900">Paid</span>
  if (order.paymentStatus === 'receipt_uploaded')
    return (
      <span className="text-[10px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded bg-[#FEC84B] text-ink" data-testid="receipt-chip">
        Receipt to check
      </span>
    )
  if (order.status === 'new') return <span className="text-[10px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded bg-[#B42318] text-white">To confirm</span>
  return <span className="text-[10px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded border border-line text-muted">Waiting for payment</span>
}
