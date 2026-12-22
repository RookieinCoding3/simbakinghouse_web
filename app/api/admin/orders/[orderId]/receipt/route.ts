import { NextRequest, NextResponse } from 'next/server'
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin'
import { requireAdmin } from '@/lib/server/adminAuth'
import { storageFileResponse } from '@/lib/server/images'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The customer's payment receipt, for the admin's order view. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  const { orderId } = await params
  try {
    const snap = await getAdminDb().collection('orders').doc(orderId).get()
    const path = snap.get('receiptPath')
    if (typeof path !== 'string') return NextResponse.json({ error: 'No receipt' }, { status: 404 })
    return await storageFileResponse(getAdminStorage().bucket().file(path))
  } catch {
    return NextResponse.json({ error: 'No receipt' }, { status: 404 })
  }
}
