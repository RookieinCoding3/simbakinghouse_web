import { NextRequest, NextResponse } from 'next/server'
import { getAdminStorage } from '@/lib/firebase/admin'
import { loadOrderForCustomer } from '@/lib/server/orderAccess'
import { readShopSettingsAdmin } from '@/lib/server/shopSettings'
import { paymentDue } from '@/lib/orderPublicView'
import { storageFileResponse } from '@/lib/server/images'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * The shop's DuitNow QR, for an order that still has to be paid. The file
 * itself stays private in Storage; ?download=1 saves it as a file (for
 * "Save QR image", to scan from the gallery in a banking app).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  const sp = request.nextUrl.searchParams
  try {
    const found = await loadOrderForCustomer(orderId, sp.get('t'), sp.get('last4'))
    if (!found || !paymentDue(found.order)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const { duitNowQrPath } = await readShopSettingsAdmin()
    if (!duitNowQrPath) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return await storageFileResponse(getAdminStorage().bucket().file(duitNowQrPath), {
      ...(sp.get('download') === '1' && { download: `SimBakingHouse-DuitNow-${orderId}.png` }),
    })
  } catch (error) {
    console.error('[orders/qr] failed:', error)
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
}
