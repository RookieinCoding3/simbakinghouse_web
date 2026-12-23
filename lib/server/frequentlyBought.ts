import { unstable_cache } from 'next/cache'
import { getAdminDb } from '@/lib/firebase/admin'

const DAYS = 90

/**
 * Product ids by how many times they were ordered online in the last 90
 * days (cancelled orders left out), most first. Cached for 6 hours so the
 * home page's regular refresh doesn't re-read the orders each time. Never
 * throws: without Admin credentials (local dev) it is simply empty, and the
 * home page shows Sim's flagged best sellers only.
 */
export const frequentlyBoughtIds = unstable_cache(
  async (): Promise<string[]> => {
    try {
      const since = new Date(Date.now() - DAYS * 86_400_000).toISOString()
      const snap = await getAdminDb().collection('orders').where('createdAt', '>=', since).select('items', 'status').get()
      const count = new Map<string, number>()
      for (const d of snap.docs) {
        if (d.get('status') === 'cancelled') continue
        const items = d.get('items')
        if (!Array.isArray(items)) continue
        // Once per order, not per unit: 10 bags in one order is one customer.
        for (const id of new Set(items.map((i: { productId?: unknown }) => i?.productId).filter((x): x is string => typeof x === 'string'))) {
          count.set(id, (count.get(id) ?? 0) + 1)
        }
      }
      return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
    } catch {
      return []
    }
  },
  ['frequently-bought-v1'],
  { revalidate: 6 * 3600 },
)
