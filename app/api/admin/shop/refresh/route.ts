import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/adminAuth'
import { refreshShop } from '@/lib/server/refreshShop'

export const runtime = 'nodejs'

/** For the few things the admin saves straight to Firestore (the product
 *  list's switches, store settings): show them in the shop now. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  refreshShop()
  return NextResponse.json({ ok: true })
}
