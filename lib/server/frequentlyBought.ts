import { unstable_cache } from 'next/cache'
import { getAdminDb } from '@/lib/firebase/admin'

const DAYS = 90
// Fewer orders than this is a few tests or one regular, not a favourite.
const MIN_ORDERS = 5

/**
 * Product ids by how many times they were ordered online in the last 90
 * days (cancelled orders left out), most first, from MIN_ORDERS up. Cached for 6 hours so the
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
      return [...count.entries()].filter(([, n]) => n >= MIN_ORDERS).sort((a, b) => b[1] - a[1]).map(([id]) => id)
    } catch {
      return []
    }
  },
  ['frequently-bought-v2'],
  { revalidate: 6 * 3600 },
)

/**
 * For "Often baked with" in the cart: per product, the products most often
 * in the same order (last 90 days, cancelled left out), best first, up to
 * 4. Only product ids leave the server — never an order, a name or a phone
 * number. Same cache and failure rules as above: empty without Admin
 * credentials, and the cart then suggests from the same category.
 */
export const coPurchasedIds = unstable_cache(
  async (): Promise<Record<string, string[]>> => {
    try {
      const since = new Date(Date.now() - DAYS * 86_400_000).toISOString()
      const snap = await getAdminDb().collection('orders').where('createdAt', '>=', since).select('items', 'status').get()
      const pairs = new Map<string, Map<string, number>>()
      for (const d of snap.docs) {
        if (d.get('status') === 'cancelled') continue
        const items = d.get('items')
        if (!Array.isArray(items)) continue
        const ids = [...new Set(items.map((i: { productId?: unknown }) => i?.productId).filter((x): x is string => typeof x === 'string'))]
        for (const a of ids) {
          for (const b of ids) {
            if (a === b) continue
            const m = pairs.get(a) ?? new Map<string, number>()
            m.set(b, (m.get(b) ?? 0) + 1)
            pairs.set(a, m)
          }
        }
      }
      const out: Record<string, string[]> = {}
      for (const [a, m] of pairs) out[a] = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([id]) => id)
      return out
    } catch {
      return {}
    }
  },
  ['co-purchased-v1'],
  { revalidate: 6 * 3600 },
)
