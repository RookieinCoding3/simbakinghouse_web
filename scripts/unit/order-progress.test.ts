import { orderProgress, isOpenOrder } from '../../lib/orderProgress'
import type { PublicOrderView } from '../../types/order'
import { test, eq, done } from './harness'

const o = (over: Partial<PublicOrderView>) => ({ status: 'new', paymentStatus: 'unpaid', awaitingTotal: false, awaitingConfirmation: false, paymentDue: false, ...over }) as PublicOrderView

test('each step says where the order is and what to do next', () => {
  eq(orderProgress(o({ awaitingConfirmation: true })), { label: 'Waiting for Sim to confirm', action: null })
  eq(orderProgress(o({ status: 'confirmed', paymentDue: true })), { label: 'Confirmed', action: 'Pay now' })
  eq(orderProgress(o({ status: 'confirmed', paymentDue: true, paymentStatus: 'receipt_uploaded' })), { label: 'Checking your payment', action: null })
  eq(orderProgress(o({ status: 'paid' })).label, 'Packing your order')
  eq(orderProgress(o({ status: 'ready' })).action, 'Show QR')
})

test('finished or month-old orders are not open', () => {
  const now = Date.parse('2026-12-25T00:00:00Z')
  const at = (status: PublicOrderView['status'], createdAt: string) => isOpenOrder({ status, createdAt }, now)
  eq(at('ready', '2026-12-20T00:00:00Z'), true)
  eq(at('collected', '2026-12-20T00:00:00Z'), false)
  eq(at('cancelled', '2026-12-20T00:00:00Z'), false)
  eq(at('new', '2026-11-01T00:00:00Z'), false)
})

done()
