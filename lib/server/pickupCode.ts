import crypto from 'crypto'
import { getServerSecret } from '@/lib/serverSecret'

// The pickup QR is "<order code>.<pickup code>". Order codes are easy to
// guess (SBH-0123), and a scan completes the order by itself, so the QR
// carries a code only the customer's own order page can show. Derived, not
// stored. The bag tag has the order code alone: scanning that only opens
// the order.

/** null for orders from before access tokens: those are collected by hand. */
export function pickupCodeFor(orderId: string, accessToken: unknown): string | null {
  if (typeof accessToken !== 'string' || !accessToken) return null
  return crypto.createHmac('sha256', getServerSecret()).update(`pickup:${orderId}:${accessToken}`).digest('hex').slice(0, 20)
}

export function pickupCodeMatches(orderId: string, accessToken: unknown, given: string): boolean {
  const real = pickupCodeFor(orderId, accessToken)
  if (!real || !/^[0-9a-f]{20}$/i.test(given)) return false
  return crypto.timingSafeEqual(Buffer.from(real), Buffer.from(given.toLowerCase()))
}
