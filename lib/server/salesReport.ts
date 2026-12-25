// Sales from website orders: money counts on the day it was confirmed paid,
// and only while the order still stands (cancelled orders are left out).

export interface SalesReport {
  days: { day: string; totalSen: number; orders: number }[]
  totalSen: number
  orders: number
  averageSen: number
  itemsSold: number
  discountSen: number
  previous: { totalSen: number; orders: number }
  top: { productId: string; name: string; qty: number; totalSen: number }[]
  offers: { name: string; orders: number; discountSen: number }[]
}

type Doc = Record<string, unknown>
const klDay = (iso: string) => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10)
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

const PAID = ['paid', 'ready', 'collected', 'completed']

/** The moment the shop confirmed the money, or null if it hasn't. */
export function paidAt(o: Doc): string | null {
  if (!PAID.includes(String(o.status ?? ''))) return null
  if (typeof o.paymentVerifiedAt === 'string') return o.paymentVerifiedAt
  const history = Array.isArray(o.statusHistory) ? (o.statusHistory as { status?: string; at?: string }[]) : []
  // Orders from before "paid" was its own step: the first step after it.
  const step = history.find((h) => h && PAID.includes(String(h.status)) && typeof h.at === 'string' && !Number.isNaN(Date.parse(h.at)))
  return step?.at ?? null
}

export function orderTotalSen(o: Doc): number {
  if (typeof o.confirmedTotalSen === 'number') return o.confirmedTotalSen
  if (typeof o.confirmedTotal === 'number') return Math.round(o.confirmedTotal * 100)
  if (typeof o.estimatedTotalSen === 'number') return o.estimatedTotalSen
  return Math.round(num(o.estimatedTotal) * 100)
}

/** `length` days ending today, against the same length just before. */
export function buildSalesReport(orders: Doc[], today: string, length: number): SalesReport {
  const start = addDays(today, 1 - length)
  const prevStart = addDays(start, -length)
  const byDay = new Map(Array.from({ length }, (_, i) => [addDays(start, i), { totalSen: 0, orders: 0 }]))
  const products = new Map<string, SalesReport['top'][number]>()
  const offers = new Map<string, SalesReport['offers'][number]>()
  const previous = { totalSen: 0, orders: 0 }
  let itemsSold = 0
  let discountSen = 0
  for (const o of orders) {
    const iso = paidAt(o)
    if (!iso) continue
    const day = klDay(iso)
    const total = orderTotalSen(o)
    if (day >= prevStart && day < start) {
      previous.totalSen += total
      previous.orders++
    }
    const d = byDay.get(day)
    if (!d) continue
    d.totalSen += total
    d.orders++
    for (const raw of Array.isArray(o.items) ? (o.items as Doc[]) : []) {
      const qty = num(raw.qty)
      const price = typeof raw.unitPriceSen === 'number' ? raw.unitPriceSen : Math.round(num(raw.unitPriceSnapshot) * 100)
      const name = String(raw.name ?? 'Item')
      const id = String(raw.productId ?? name)
      const p = products.get(id) ?? { productId: id, name, qty: 0, totalSen: 0 }
      p.qty += qty
      p.totalSen += qty * price
      products.set(id, p)
      itemsSold += qty
    }
    const promo = o.promo as { totalDiscountSen?: number; discounts?: { promoId?: string; name?: string; discountSen?: number }[] } | undefined
    discountSen += num(promo?.totalDiscountSen)
    for (const x of Array.isArray(promo?.discounts) ? promo.discounts : []) {
      const key = String(x.promoId ?? x.name)
      const f = offers.get(key) ?? { name: String(x.name ?? 'Offer'), orders: 0, discountSen: 0 }
      f.orders++
      f.discountSen += num(x.discountSen)
      offers.set(key, f)
    }
  }
  const days = [...byDay].map(([day, v]) => ({ day, ...v }))
  const totalSen = days.reduce((s, d) => s + d.totalSen, 0)
  const count = days.reduce((s, d) => s + d.orders, 0)
  return {
    days,
    totalSen,
    orders: count,
    averageSen: count ? Math.round(totalSen / count) : 0,
    itemsSold,
    discountSen,
    previous,
    top: [...products.values()].sort((a, b) => b.totalSen - a.totalSen || b.qty - a.qty).slice(0, 10),
    offers: [...offers.values()].sort((a, b) => b.orders - a.orders),
  }
}
