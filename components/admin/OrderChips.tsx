import { cn } from '@/lib/utils/cn'
import { chip } from './ui'
import { groupOf, type AdminOrder } from '@/lib/admin/normalizeOrder'

const GROUP_LABEL = { pending: 'Pending', preparing: 'Paid, to pack', ready: 'Ready', completed: 'Completed', cancelled: 'Cancelled' } as const
const GROUP_STYLE = {
  pending: 'bg-[#FFF6E5] text-[#93370D]',
  preparing: 'bg-[#E7F3EC] text-[#1F5E3B]',
  ready: 'bg-[#E8F1FB] text-[#1D4E80]',
  completed: 'bg-sand text-muted',
  cancelled: 'bg-sand text-muted',
} as const

export function StatusChip({ order }: { order: AdminOrder }) {
  const g = groupOf(order.status)
  return (
    <span className={cn(chip, g ? GROUP_STYLE[g] : 'border border-[#B42318] text-[#B42318]')} data-testid="status-chip">
      {g ? GROUP_LABEL[g] : order.rawStatus || 'no status'}
    </span>
  )
}

/** Payment, for orders still waiting on it. */
export function PaymentChip({ order }: { order: AdminOrder }) {
  if (order.paymentStatus === 'verified') return <span className={cn(chip, 'bg-[#E7F3EC] text-[#1F5E3B]')}>Paid</span>
  if (order.paymentStatus === 'receipt_uploaded') return <span className={cn(chip, 'bg-[#FEC84B] text-ink')} data-testid="receipt-chip">Receipt to check</span>
  if (order.status === 'new') return <span className={cn(chip, 'bg-[#B42318] text-white')}>To confirm</span>
  return <span className={cn(chip, 'border border-line text-muted')}>Waiting for payment</span>
}
