import crypto from 'crypto'
import { getAdminDb } from '@/lib/firebase/admin'
import type { Order } from '@/types/order'

export const ORDER_ID_PATTERN = /^SBH-\d{4,}$/

export function newAccessToken(): string {
  return crypto.randomBytes(18).toString('base64url')
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

/**
 * The order, if the caller holds its link: the access token (?t=), or — only
 * for orders placed before tokens existed — the phone's last 4 digits. The
 * same null for "no such order" and "wrong token", so nobody can probe
 * which order codes exist.
 */
export async function loadOrderForCustomer(orderId: string, token: string | null, last4: string | null): Promise<{ order: Order; ref: FirebaseFirestore.DocumentReference } | null> {
  if (!ORDER_ID_PATTERN.test(orderId)) return null
  const ref = getAdminDb().collection('orders').doc(orderId)
  const snap = await ref.get()
  if (!snap.exists) return null
  const order = snap.data() as Order
  if (order.accessToken) {
    if (!token || !same(token, order.accessToken)) return null
  } else if (!last4 || !/^\d{4}$/.test(last4) || order.phoneLast4 !== last4) {
    return null
  }
  return { order, ref }
}
