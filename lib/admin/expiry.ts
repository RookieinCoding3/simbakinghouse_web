// What to do about stock that is going off: grouping, wording and the
// offer that clears it. Pure, so the page and the tests share it.
import type { SaleEventPromo } from '@/lib/promotions/types'

/** Expiry dates are hidden in the admin until there is a good way to tell
 *  one packed batch from the next. Dates already saved are kept, and the
 *  iPad app is not affected. Set to true to bring every screen back. */
export const EXPIRY_ON: boolean = false

export interface ExpiryItem {
  batchId: string
  productId: string
  name: string
  unit: string
  imageUrl: string
  qtyMilli: number
  expiryDate: string
  supplierName: string | null
  unitCostSen: number | null
  sellPriceSen: number | null
}
export type ExpiryGroupKey = 'expired' | 'week' | 'month' | 'later'

const DAY = 86_400_000
const at = (day: string) => Date.parse(`${day}T00:00:00Z`)
export const daysUntil = (day: string, today: string) => Math.round((at(day) - at(today)) / DAY)
export const plusDays = (day: string, n: number) => new Date(at(day) + n * DAY).toISOString().slice(0, 10)
export const shortDay = (day: string, year = false) =>
  new Date(at(day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' })

export function daysLeftText(d: number): string {
  if (d < -1) return `${-d} days past`
  if (d === -1) return 'Expired yesterday'
  if (d === 0) return 'Last day today'
  return d === 1 ? '1 day left' : `${d} days left`
}

/** Soonest first; nothing further than 90 days. Its last day is still good. */
export function groupByExpiry(items: ExpiryItem[], today: string): Record<ExpiryGroupKey, ExpiryItem[]> {
  const out: Record<ExpiryGroupKey, ExpiryItem[]> = { expired: [], week: [], month: [], later: [] }
  for (const i of [...items].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate) || a.name.localeCompare(b.name))) {
    const d = daysUntil(i.expiryDate, today)
    if (d < 0) out.expired.push(i)
    else if (d <= 7) out.week.push(i)
    else if (d <= 30) out.month.push(i)
    else if (d <= 90) out.later.push(i)
  }
  return out
}

/** What the stock cost to buy; batches with no cost entered are left out. */
export const costOf = (items: ExpiryItem[]) => items.reduce((s, i) => s + (i.unitCostSen === null ? 0 : Math.round((i.qtyMilli * i.unitCostSen) / 1000)), 0)

/** Suggested % off: the closer the date, the bigger the cut. */
export const suggestedPercent = (daysLeft: number) => (daysLeft <= 7 ? 50 : daysLeft <= 14 ? 30 : daysLeft <= 30 ? 20 : 10)

/** An offer on one product that switches itself off on the batch's last day. */
export function clearanceOffer(item: ExpiryItem, percent: number, today: string, id: string): SaleEventPromo {
  return {
    id,
    name: `Clear ${item.name}`.slice(0, 80),
    active: true,
    type: 'PRODUCT_BADGE',
    startDate: today,
    endDate: item.expiryDate,
    badgeConfig: { badgeTextEn: `${percent}% OFF`, badgeTextZh: '特价', badgeColor: 'terracotta', productIds: [item.productId], discountPercent: percent },
  }
}
