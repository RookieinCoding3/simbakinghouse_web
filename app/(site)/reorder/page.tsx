import { redirect } from 'next/navigation'

// The "Reorder these items" button in the order_cancelled WhatsApp message.
// Meta only allows a button URL variable at the very end, so the template
// URL is /reorder?orderId={{1}} and {{1}} carries "SBH-0042.<order token>"
// (lib/server/orderNotifications.ts reorderButtonParam). This sends the
// customer to that order's page with the reorder button ready; the order
// page checks the token, so a guessed code alone shows nothing.
export default async function ReorderPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const raw = typeof sp.orderId === 'string' ? sp.orderId : ''
  const dot = raw.indexOf('.')
  const orderId = (dot === -1 ? raw : raw.slice(0, dot)).toUpperCase()
  const token = dot === -1 ? (typeof sp.t === 'string' ? sp.t : '') : raw.slice(dot + 1)
  if (!/^SBH-\d{4,}$/.test(orderId)) redirect('/products')
  const q = [token && /^[A-Za-z0-9_-]{10,100}$/.test(token) ? `t=${encodeURIComponent(token)}` : '', 'reorder=true'].filter(Boolean).join('&')
  redirect(`/order/${orderId}?${q}`)
}
