import { NextRequest, NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { refuseCron } from '@/lib/server/cronAuth'
import { publicBaseUrl } from '@/lib/server/orderNotifications'
import { Refused, transitionOrder } from '@/lib/server/orderTransition'
import { pushToOwners } from '@/lib/server/ownerPush'
import { addDays, klToday } from '@/lib/server/stockView'

// Every morning before the shop opens (vercel.json, 22:00 UTC = 6:00 am KL;
// the free plan runs a job once a day, some time within that hour):
//   1. closes orders that were confirmed but never paid, one full day after
//      their pickup day, so the stock held for them can be sold again;
//   2. sends the owner's devices one summary of what is waiting.
// An order Sim has not confirmed, or one with a receipt, is never closed.
export const runtime = 'nodejs'

const MAX_CLOSED = 50
const CRON = { uid: 'system:morning', email: null, role: 'owner' as const }

type Doc = Record<string, unknown>
const neverPaid = (o: Doc) =>
  (o.status === 'confirmed' || o.status === 'awaiting_payment') && !o.receiptPath && o.paymentStatus !== 'receipt_uploaded' && o.paymentStatus !== 'verified'

export async function GET(request: NextRequest) {
  const refused = refuseCron(request)
  if (refused) return refused
  try {
    const db = getAdminDb()
    const today = klToday()
    const lastDay = addDays(today, -2)
    const missed = (o: Doc) => neverPaid(o) && typeof o.collectDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.collectDate) && o.collectDate <= lastDay
    const open = await db.collection('orders').where('status', 'in', ['new', 'confirmed', 'awaiting_payment', 'paid', 'ready']).get()

    const closed: string[] = []
    for (const d of open.docs.filter((x) => missed(x.data())).slice(0, MAX_CLOSED)) {
      try {
        // Checked again in the transaction: a receipt may have just arrived.
        await transitionOrder({ orderId: d.id, to: 'cancelled', caller: CRON, baseUrl: publicBaseUrl(request.nextUrl.origin), cancelReason: 'Not paid by the pickup day', only: missed })
        closed.push(d.id)
      } catch (error) {
        if (!(error instanceof Refused)) console.error(`[cron/morning] closing ${d.id} failed:`, error)
      }
    }

    const left = open.docs.filter((d) => !closed.includes(d.id)).map((d) => d.data())
    const count = (f: (o: Doc) => boolean) => left.filter(f).length
    const parts = [
      [count((o) => o.status === 'new' && o.paymentStatus !== 'receipt_uploaded'), 'to confirm'],
      [count((o) => o.paymentStatus === 'receipt_uploaded' && o.status !== 'paid' && o.status !== 'ready'), 'payment to check'],
      [count((o) => o.status === 'paid'), 'to pack'],
      [count(neverPaid), 'not paid yet'],
      [count((o) => o.status === 'ready'), 'waiting for pickup'],
      [closed.length, 'closed, never paid'],
    ].filter(([n]) => n)
    if (parts.length) {
      await pushToOwners({ title: 'Good morning. Orders today', body: parts.map(([n, what]) => `${n} ${what}`).join(', '), path: '/admin/overview', tag: 'morning' })
    }
    return NextResponse.json({ closed, waiting: left.length })
  } catch (error) {
    console.error('[cron/morning] failed:', error)
    return NextResponse.json({ error: 'Morning job failed' }, { status: 500 })
  }
}
