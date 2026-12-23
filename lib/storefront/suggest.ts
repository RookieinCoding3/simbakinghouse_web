import type { Product } from '@/types/product'
import { productAvailability, onlineUnits, compareForShop } from '@/lib/productView'

/**
 * "Often baked with" in the cart: at most `max` products not already in
 * it. Products bought together with the cart's items come first (from
 * past orders, ids only); then the cart's own categories, best sellers
 * first. Only in-stock, single-size products, so one tap adds them.
 */
export function suggestFor(cartIds: string[], products: Product[], together: Record<string, string[]>, max = 2): Product[] {
  const inCart = new Set(cartIds)
  const byId = new Map(products.map((p) => [p.id, p]))
  const ok = (p: Product | undefined): p is Product => !!p && !inCart.has(p.id) && productAvailability(p).sellable && onlineUnits(p).length === 1
  const picked: Product[] = []
  const add = (p: Product | undefined) => {
    if (picked.length < max && ok(p) && !picked.includes(p)) picked.push(p)
  }
  for (const id of cartIds) for (const other of together[id] ?? []) add(byId.get(other))
  const categories = new Set(cartIds.map((id) => byId.get(id)?.category).filter(Boolean))
  for (const p of products.filter((p) => categories.has(p.category)).sort(compareForShop)) add(p)
  return picked
}
