import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/adminAuth'
import { handleRouteError } from '@/lib/server/http'
import { parseSubscription, pushToDevice, removeDevice, saveDevice, vapidKeys } from '@/lib/server/ownerPush'

export const runtime = 'nodejs'

/** The public key a device subscribes with. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  return NextResponse.json({ publicKey: vapidKeys().publicKey })
}

/** Sign this device up for order alerts; `hello` sends one straight away. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  const body = (await request.json().catch(() => null)) as { subscription?: unknown; hello?: unknown } | null
  const sub = parseSubscription(body?.subscription)
  if (!sub) return NextResponse.json({ error: 'This browser cannot receive alerts.' }, { status: 400 })
  try {
    await saveDevice(auth.caller.uid, sub)
    const sent = body?.hello === true ? await pushToDevice(sub, { title: 'Order alerts are on', body: 'New orders and receipts will show here, even with the admin closed.', path: '/admin/orders', tag: 'hello' }) : null
    return NextResponse.json({ ok: true, sent })
  } catch (error) {
    return handleRouteError('admin/push', error)
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null
  if (typeof body?.endpoint !== 'string') return NextResponse.json({ error: 'Unknown device.' }, { status: 400 })
  try {
    await removeDevice(body.endpoint)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return handleRouteError('admin/push', error)
  }
}
