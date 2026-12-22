import { FieldValue } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebase/admin'
import { pickupText } from '@/lib/pickup'
import { SITE_URL, SHOP_MAPS_URL } from '@/lib/site'
import { sendTemplate, type TemplateKey } from '@/lib/whatsapp'

export type OrderMessage = Exclude<TemplateKey, 'otp'>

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

export function orderLink(baseUrl: string, orderId: string, accessToken: unknown, extra = ''): string {
  const token = typeof accessToken === 'string' && accessToken ? `t=${encodeURIComponent(accessToken)}` : ''
  const query = [token, extra].filter(Boolean).join('&')
  return `${baseUrl}/order/${encodeURIComponent(orderId)}${query ? `?${query}` : ''}`
}

function itemsSummary(items: unknown): string {
  if (!Array.isArray(items)) return '-'
  return items
    .map((i: Record<string, unknown>) => {
      const label = typeof i.sellUnitLabel === 'string' && i.sellUnitLabel ? ` (${i.sellUnitLabel})` : ''
      return `${Number(i.qty) || 1} x ${String(i.name ?? 'Item')}${label}`
    })
    .join(', ')
}

/** {{1}} of the reorder button: "SBH-0042.<token>" (or just the code for
 *  orders placed before tokens existed). Only URL-safe characters. */
export function reorderButtonParam(o: Record<string, unknown>): string {
  const id = String(o.orderId ?? '')
  return typeof o.accessToken === 'string' && o.accessToken ? `${id}.${o.accessToken}` : id
}

/** The template parameters for an order message, in template order. */
export function orderMessageParams(key: OrderMessage, o: Record<string, unknown>, baseUrl: string): string[] {
  const id = String(o.orderId ?? '')
  const name = String(o.customerName ?? '').trim() || 'there'
  const slot = (o.pickupSlot ?? null) as { date?: string; start?: string; end?: string } | null
  const pickup = pickupText((slot?.date ?? o.collectDate ?? null) as string | null, (slot?.start ?? o.collectTime ?? null) as string | null, slot?.end ?? null)
  const total = Number(o.confirmedTotal ?? o.estimatedTotal ?? 0).toFixed(2)
  const link = orderLink(baseUrl, id, o.accessToken)
  switch (key) {
    case 'order_confirmed':
      return [name, id, itemsSummary(o.items), total, pickup, link]
    case 'payment_verified':
      return [name, id, pickup, link]
    case 'order_ready':
      return [name, id, pickup, SHOP_MAPS_URL, `${link}#pickup-qr`]
    case 'order_cancelled':
      // The reorder link is the template's URL button (see reorderButtonParam).
      return [name, id, String(o.cancelReason ?? '').trim() || 'Not given']
  }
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
