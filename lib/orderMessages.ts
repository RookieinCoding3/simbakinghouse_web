import { pickupText } from '@/lib/pickup'
import { TEMPLATES, cleanParam, renderTemplate, type TemplateKey } from '@/lib/whatsappTemplates'

// What each order message says, from the order as stored. Pure: used by the
// server (sending through YCloud) and by the admin page (a WhatsApp chat
// with the same text already typed, for when automatic sending is off).

export type OrderMessage = Exclude<TemplateKey, 'otp'>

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
      return [name, id, pickup, `${link}#pickup-qr`]
    case 'order_cancelled':
      // The reorder link is the template's URL button (see reorderButtonParam).
      return [name, id, String(o.cancelReason ?? '').trim() || 'Not given']
  }
}

/** The same message as plain text, for Sim to send from her own WhatsApp.
 *  Templates have a button for reordering; a chat needs the link itself. */
export function manualOrderText(key: OrderMessage, o: Record<string, unknown>, baseUrl: string): string {
  const text = renderTemplate(key, orderMessageParams(key, o, baseUrl).map((p) => cleanParam(p)))
  if (!TEMPLATES[key].button) return text
  return text.replace('Tap the button below to order the same items again.', `Order the same items again: ${baseUrl}/reorder?orderId=${reorderButtonParam(o)}`)
}
