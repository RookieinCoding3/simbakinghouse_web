import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/adminAuth'
import { notifyOrder, publicBaseUrl, type OrderMessage } from '@/lib/server/orderNotifications'
import { ORDER_ID_PATTERN } from '@/lib/server/orderAccess'

export const runtime = 'nodejs'

const MESSAGES: OrderMessage[] = ['order_confirmed', 'payment_verified', 'order_ready', 'order_cancelled']

/**
 * Admin only: (re)send one of an order's WhatsApp messages, e.g. after a
 * failed send. Order messages are otherwise sent automatically by the
 * order and status-change routes.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  const body = (await request.json().catch(() => null)) as { orderId?: unknown; message?: unknown } | null
  const orderId = typeof body?.orderId === 'string' ? body.orderId : ''
  const message = body?.message as OrderMessage
  if (!ORDER_ID_PATTERN.test(orderId) || !MESSAGES.includes(message)) return NextResponse.json({ error: 'Unknown order or message.' }, { status: 400 })
  const record = await notifyOrder(orderId, message, publicBaseUrl(request.nextUrl.origin), { force: true })
  if (!record) return NextResponse.json({ error: 'Could not send. Try again.' }, { status: 500 })
  if (!record.ok) return NextResponse.json({ error: `WhatsApp did not accept the message (${record.error ?? 'unknown error'}).`, record }, { status: 502 })
  return NextResponse.json({ ok: true, record })
}
