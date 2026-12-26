import type { Product } from '@/types/product'
import { onlineUnits, productAvailability } from '@/lib/productView'

export const GOES_WITH_MAX = 4

/** Product ids Sim chose for "Goes well with", tidied: real ids, no
 *  repeats, 4 at most, in her order. */
export function readGoesWith(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x)))].slice(0, GOES_WITH_MAX)
}

/** Her choices that can be bought today. Deleted or sold-out ones drop out. */
export function chosenFor(product: Product, products: Product[]): Product[] {
  const byId = new Map(products.map((p) => [p.id, p]))
  return (product.goesWith ?? [])
    .map((id) => byId.get(id))
    .filter((p): p is Product => !!p && p.id !== product.id && productAvailability(p).sellable && onlineUnits(p).length > 0)
}
