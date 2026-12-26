import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/adminAuth'
import { KNOWN_STATUSES } from '@/lib/admin/normalizeOrder'
import { publicBaseUrl } from '@/lib/server/orderNotifications'
import { Refused, transitionOrder } from '@/lib/server/orderTransition'
import type { OrderStatus } from '@/types/order'

export const runtime = 'nodejs'

/** An admin moves an order to its next status (lib/server/orderTransition.ts). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  const { orderId } = await params
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const to = body?.to as OrderStatus
  if (!KNOWN_STATUSES.includes(to)) return NextResponse.json({ error: 'Unknown status.' }, { status: 400 })
  const confirmedTotalSen = typeof body?.confirmedTotalSen === 'number' && Number.isInteger(body.confirmedTotalSen) && body.confirmedTotalSen >= 0 ? body.confirmedTotalSen : null
  const cancelReason = typeof body?.cancelReason === 'string' ? body.cancelReason.trim().slice(0, 300) : ''
  const ranOut = Array.isArray(body?.ranOut) ? body.ranOut.filter((x): x is string => typeof x === 'string').slice(0, 100) : []
  // Sent by the scanner: the customer's pickup QR must be the real one.
  const pickupCode = typeof body?.pickupCode === 'string' ? body.pickupCode : null
  if (pickupCode !== null && to !== 'collected') return NextResponse.json({ error: 'Unknown status.' }, { status: 400 })
  if (to === 'cancelled' && !cancelReason) return NextResponse.json({ error: 'Enter a reason.' }, { status: 400 })
  try {
    const result = await transitionOrder({ orderId, to, caller: auth.caller, baseUrl: publicBaseUrl(request.nextUrl.origin), confirmedTotalSen, cancelReason, ranOut, pickupCode })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    if (error instanceof Refused) return NextResponse.json({ error: error.message, ...error.data }, { status: error.status })
    console.error('[admin/orders/transition] failed:', error)
    return NextResponse.json({ error: 'Could not update the order. Try again.' }, { status: 500 })
  }
}
