import { NextRequest, NextResponse } from 'next/server'
import { Timestamp } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebase/admin'
import { requireAdmin } from '@/lib/server/adminAuth'
import { handleRouteError } from '@/lib/server/http'
import { addDays, klToday } from '@/lib/server/stockView'
import { buildSalesReport } from '@/lib/server/salesReport'

export const runtime = 'nodejs'

const LENGTHS = [7, 30, 90]

/** Sales for the last 7, 30 or 90 days, and stock taken off the shelf. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  try {
    const wanted = Number(request.nextUrl.searchParams.get('days'))
    const length = LENGTHS.includes(wanted) ? wanted : 7
    const db = getAdminDb()
    const today = klToday()
    const kl = (day: string) => new Date(`${day}T00:00:00+08:00`)
    // An order paid in the window was last changed in it or later.
    const [orders, wastage, batchCosts, products] = await Promise.all([
      db
        .collection('orders')
        .where('updatedAt', '>=', kl(addDays(today, 1 - 2 * length)).toISOString())
        .select('status', 'paymentVerifiedAt', 'statusHistory', 'confirmedTotalSen', 'confirmedTotal', 'estimatedTotalSen', 'estimatedTotal', 'items', 'promo')
        .get(),
      db.collection('wastage').where('createdAt', '>=', Timestamp.fromDate(kl(addDays(today, 1 - length)))).get(),
      db.collection('batchCosts').get(),
      db.collection('products').select('name').get(),
    ])
    const cost = new Map(batchCosts.docs.map((d) => [d.id, d.get('unitCostSen')]))
    const name = new Map(products.docs.map((d) => [d.id, String(d.get('name') ?? 'Item')]))
    const lost = new Map<string, { name: string; costSen: number; times: number }>()
    for (const d of wastage.docs) {
      const id = String(d.get('productId') ?? '')
      const unitCost = cost.get(String(d.get('batchId') ?? ''))
      const w = lost.get(id) ?? { name: name.get(id) ?? 'Item', costSen: 0, times: 0 }
      w.times++
      if (typeof unitCost === 'number') w.costSen += Math.round((Number(d.get('qtyMilli') ?? 0) * unitCost) / 1000)
      lost.set(id, w)
    }
    const thrown = [...lost.values()].sort((a, b) => b.costSen - a.costSen)
    return NextResponse.json({
      length,
      report: buildSalesReport(orders.docs.map((d) => d.data()), today, length),
      wastage: { costSen: thrown.reduce((s, w) => s + w.costSen, 0), items: thrown.slice(0, 5) },
    })
  } catch (error) {
    return handleRouteError('admin/reports', error)
  }
}
