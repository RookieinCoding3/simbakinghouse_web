import type { Order, PaymentStatus, PublicOrderView } from '@/types/order'
import { pickupText } from '@/lib/pickup'

export function paymentStatusOf(order: Pick<Order, 'paymentStatus' | 'status'>): PaymentStatus {
  if (order.paymentStatus === 'verified' || order.paymentStatus === 'receipt_uploaded') return order.paymentStatus
  // Orders paid before in-site payment existed have no paymentStatus.
  return order.status === 'paid' || order.status === 'ready' || order.status === 'collected' ? 'verified' : 'unpaid'
}

/** Older orders with "Ask for price" lines wait for Sim to set the total. */
export function awaitingTotal(order: Pick<Order, 'priceToConfirm' | 'confirmedTotal'>): boolean {
  return order.priceToConfirm === true && order.confirmedTotal === null
}

/** Placed, and waiting for Sim to check the shelf and confirm. Nobody pays
 *  before that. (A receipt can only be there on orders from before this
 *  step existed.) */
export function awaitingConfirmation(order: Order): boolean {
  return order.status === 'new' && paymentStatusOf(order) !== 'verified' && !awaitingTotal(order)
}

/** Payment is still to be made by the customer: only once Sim confirmed. */
export function paymentDue(order: Order): boolean {
  return ['confirmed', 'awaiting_payment'].includes(order.status) && paymentStatusOf(order) !== 'verified' && !awaitingTotal(order)
}

/** Deliberately narrow: never the full phone number, Sim's notes, stock
 *  records or anything else the order page doesn't show. */
export function toPublicOrderView(order: Order, extra: { qrAvailable?: boolean; receiptUrl?: string; pickupCode?: string } = {}): PublicOrderView {
  const slot = order.pickupSlot
  const date = slot?.date ?? order.collectDate ?? null
  const start = slot?.start ?? order.collectTime ?? null
  const end = slot?.end ?? null
  return {
    orderId: order.orderId,
    status: order.status,
    paymentStatus: paymentStatusOf(order),
    fulfilment: order.fulfilment,
    ...(order.courierNote && { courierNote: order.courierNote }),
    customerName: order.customerName,
    pickup: { date, start, end, label: pickupText(date, start, end) },
    items: order.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      qty: i.qty,
      unitPriceSnapshot: i.unitPriceSnapshot,
      ...(i.sellUnitId && { sellUnitId: i.sellUnitId }),
      ...(i.sellUnitLabel && { sellUnitLabel: i.sellUnitLabel }),
    })),
    total: order.confirmedTotal ?? order.estimatedTotal,
    discounts: (order.promo?.discounts ?? []).map((d) => ({ name: d.name, discountSen: d.discountSen })),
    awaitingTotal: awaitingTotal(order),
    awaitingConfirmation: awaitingConfirmation(order),
    paymentDue: paymentDue(order),
    qrAvailable: extra.qrAvailable === true,
    ...(extra.pickupCode && order.status === 'ready' && { pickupCode: extra.pickupCode }),
    ...(extra.receiptUrl && { receiptUrl: extra.receiptUrl }),
    ...(order.receiptUploadedAt && { receiptUploadedAt: order.receiptUploadedAt }),
    ...(order.cancelReason && { cancelReason: order.cancelReason }),
    createdAt: order.createdAt,
  }
}
