import crypto from 'crypto'
import { getAdminDb } from '@/lib/firebase/admin'
import type { Order } from '@/types/order'

/** The checkout page's own code for one attempt to order. The same code sent
 *  again (answer lost, pressed twice) gets the order it already made. Tied to
 *  the phone number, so a code is no use to anybody else. */
export function requestRef(requestId: unknown, phone: string): FirebaseFirestore.DocumentReference | null {
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(requestId)) return null
  const id = crypto.createHash('sha256').update(`${phone}:${requestId}`).digest('hex')
  return getAdminDb().collection('orderRequests').doc(id)
}

export async function orderAlreadyMade(ref: FirebaseFirestore.DocumentReference | null) {
  const orderId = ref && (await ref.get()).get('orderId')
  if (typeof orderId !== 'string') return null
  const order = (await getAdminDb().collection('orders').doc(orderId).get()).data() as Order | undefined
  return order?.accessToken ? { orderId, total: order.estimatedTotal, accessToken: order.accessToken } : null
}

export function isAlreadyExists(error: unknown): boolean {
  return (error as { code?: unknown })?.code === 6
}
