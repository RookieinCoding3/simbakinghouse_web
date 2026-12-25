import type { PublicOrderView } from '@/types/order'

export interface OrderProgress {
  /** Where the order is now, in a few words. */
  label: string
  /** What the customer does next, if anything. */
  action: string | null
}

type Progress = Pick<PublicOrderView, 'status' | 'paymentStatus' | 'awaitingTotal' | 'awaitingConfirmation' | 'paymentDue'>

/** One wording for an order's status, shared by the open-order strip, Your
 *  orders and the account page. */
export function orderProgress(o: Progress): OrderProgress {
  if (o.status === 'cancelled') return { label: 'Cancelled', action: null }
  if (o.status === 'collected') return { label: 'Collected', action: null }
  if (o.status === 'ready') return { label: 'Ready to collect', action: 'Show QR' }
  if (o.status === 'paid') return { label: 'Packing your order', action: null }
  if (o.paymentStatus === 'receipt_uploaded') return { label: 'Checking your payment', action: null }
  if (o.awaitingTotal) return { label: 'Confirming your total', action: null }
  if (o.awaitingConfirmation) return { label: 'Waiting for Sim to confirm', action: null }
  if (o.paymentDue) return { label: 'Confirmed', action: 'Pay now' }
  return { label: 'Order received', action: null }
}

const OPEN_DAYS = 30

/** Still moving, and recent: an order nobody ever closed doesn't follow the
 *  customer around the shop for good. */
export function isOpenOrder(o: Pick<PublicOrderView, 'status' | 'createdAt'>, now = Date.now()): boolean {
  if (o.status === 'collected' || o.status === 'cancelled') return false
  return now - Date.parse(o.createdAt) < OPEN_DAYS * 86_400_000
}
