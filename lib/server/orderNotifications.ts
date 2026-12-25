import { FieldValue } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebase/admin'
import { SITE_URL } from '@/lib/site'
import { sendTemplate } from '@/lib/whatsapp'
import { orderMessageParams, reorderButtonParam, type OrderMessage } from '@/lib/orderMessages'

export { orderLink, orderMessageParams, reorderButtonParam, type OrderMessage } from '@/lib/orderMessages'

/** One entry per message attempt, kept on the order (notifications[]) so
 *  the admin can see what reached the customer and resend if not. */
export interface NotificationRecord {
  key: OrderMessage
  at: string
  ok: boolean
  mode: string
  messageId?: string
  error?: string
}

/** The site address for links in messages: always the real domain in
 *  production; the request's own origin on previews and locally. */
export function publicBaseUrl(requestOrigin?: string): string {
  if (process.env.PUBLIC_SITE_URL) return process.env.PUBLIC_SITE_URL.replace(/\/$/, '')
  if (process.env.VERCEL_ENV === 'production') return SITE_URL
  return requestOrigin ?? SITE_URL
}

/**
 * Sends an order message to the customer and records the attempt on the
 * order. Skips a message that already went out successfully unless `force`
 * (the admin's Resend). Never throws.
 */
export async function notifyOrder(orderId: string, key: OrderMessage, baseUrl: string, opts: { force?: boolean } = {}): Promise<NotificationRecord | null> {
  try {
    const ref = getAdminDb().collection('orders').doc(orderId)
    const snap = await ref.get()
    if (!snap.exists) return null
    const o = snap.data() as Record<string, unknown>
    const history = Array.isArray(o.notifications) ? (o.notifications as NotificationRecord[]) : []
    if (!opts.force && history.some((n) => n.key === key && n.ok)) return null
    const phone = String(o.customerPhone ?? '')
    const result = await sendTemplate(phone, key, orderMessageParams(key, o, baseUrl), key === 'order_cancelled' ? reorderButtonParam(o) : undefined)
    const record: NotificationRecord = {
      key,
      at: new Date().toISOString(),
      ok: result.ok,
      mode: result.mode,
      ...(result.messageId && { messageId: result.messageId }),
      ...(result.error && { error: result.error }),
    }
    await ref.update({ notifications: FieldValue.arrayUnion(record) })
    return record
  } catch (error) {
    console.error(`[notify] ${key} for ${orderId} failed:`, error)
    return null
  }
}
