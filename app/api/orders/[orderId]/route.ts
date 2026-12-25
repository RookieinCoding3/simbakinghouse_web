import { NextRequest, NextResponse } from 'next/server'
import { readShopSettingsAdmin } from '@/lib/server/shopSettings'
import { loadOrderForCustomer } from '@/lib/server/orderAccess'
import { toPublicOrderView } from '@/lib/orderPublicView'
import { pickupCodeFor } from '@/lib/server/pickupCode'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The customer's order page data. ?t= (order link) or, for older orders, ?last4=. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  const sp = request.nextUrl.searchParams
  try {
    const found = await loadOrderForCustomer(orderId, sp.get('t'), sp.get('last4'))
    if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const { order } = found

    const settings = await readShopSettingsAdmin()
    // Served by our own route (receipt/route.ts), never a public Storage URL.
    const receiptUrl =
      order.receiptPath && order.accessToken
        ? `/api/orders/${encodeURIComponent(order.orderId)}/receipt?t=${encodeURIComponent(order.accessToken)}&v=${encodeURIComponent(order.receiptUploadedAt ?? '')}`
        : undefined
    return NextResponse.json(toPublicOrderView(order, { qrAvailable: !!settings.duitNowQrPath, receiptUrl, pickupCode: pickupCodeFor(order.orderId, order.accessToken) ?? undefined }), {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('[orders] failed to read order:', error)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
