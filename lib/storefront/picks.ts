import type { Product } from '@/types/product'
import { productAvailability, isBestSeller, compareForShop } from '@/lib/productView'
import { CATEGORY_ORDER } from './categories'

export const hasPhoto = (p: Product) => !!p.imageUrl && !p.imageUrl.includes('placeholder')

/**
 * Signature Picks: Sim's picks (isSpotlight) in her order, then her best
 * sellers, then what customers order most, then anything in stock with a
 * photo. In stock only, with a photo (a large card with no photo would
 * look unfinished), at most `max`.
 */
export function pickSignature(products: Product[], frequentIds: string[], max = 3): Product[] {
  const ok = (p: Product | undefined): p is Product => !!p && productAvailability(p).sellable && hasPhoto(p)
  const out: Product[] = []
  const add = (p: Product | undefined) => {
    if (out.length < max && ok(p) && !out.includes(p)) out.push(p)
  }
  products.filter((p) => p.isSpotlight).forEach(add)
  products.filter(isBestSeller).forEach(add)
  const byId = new Map(products.map((p) => [p.id, p]))
  frequentIds.forEach((id) => add(byId.get(id)))
  // Still short (little order history yet): the core aisles first, one
  // product per aisle, so the picks show the range.
  for (const name of CATEGORY_ORDER) add(products.filter((p) => p.category === name && ok(p) && !out.includes(p)).sort(compareForShop)[0])
  products.forEach(add)
  return out
}

/** Real favourites only: Sim's picks, her best sellers, then what customers
 *  order most. Never filled up with anything else. */
export function favourites(products: Product[], frequentIds: string[], max = 8): Product[] {
  const byId = new Map(products.map((p) => [p.id, p]))
  const all = [...products.filter((p) => p.isSpotlight), ...products.filter(isBestSeller), ...frequentIds.map((id) => byId.get(id))]
  return [...new Set(all)].filter((p): p is Product => !!p && productAvailability(p).sellable && hasPhoto(p)).slice(0, max)
}

/** Browsing order for grids: what can be bought first, products with a
 *  photo before those without, then the shop's own order. */
export function forDisplay(products: Product[]): Product[] {
  const rank = (p: Product) => (productAvailability(p).sellable ? 0 : 2) + (hasPhoto(p) ? 0 : 1)
  return [...products].sort((a, b) => rank(a) - rank(b) || compareForShop(a, b))
}

/** The home page's four: what is on offer, then real favourites, then one
 *  premix from each bake in turn. Only what can be bought and has a photo,
 *  and a photo the page already shows as a bake's cover only if short. */
export function homePicks(
  products: Product[],
  { onOffer, frequentIds, bakes }: { onOffer: Product[]; frequentIds: string[]; bakes: { cover: string; main: Product[] }[] },
  max = 4,
): Product[] {
  const covers = new Set(bakes.map((b) => b.cover))
  const rows = bakes.map((b) => b.main.filter((p) => p.category === 'Premix' && !covers.has(p.imageUrl)))
  const inTurn = Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => r[i] ?? [])).flat()
  const last = bakes.flatMap((b) => b.main) // a small shop: a repeated photo beats an empty row
  const all = [...onOffer, ...favourites(products, frequentIds), ...inTurn, ...last]
  return [...new Set(all)].filter((p) => productAvailability(p).sellable && hasPhoto(p)).slice(0, max)
}

/** One line for a Signature Pick: Sim's tagline, else her description's
 *  first sentence, never cut mid-word. */
export function oneLine(p: Product, max = 120): string {
  const text = (p.tagline || p.description || '').replace(/\s+/g, ' ').trim()
  const first = text.match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? text
  if (first.length <= max) return first
  const cut = first.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:\s]+$/, '')}…`
}

/** A product for a client-side grid: everything a card and the bag need,
 *  without the long texts (they stay on the product's own page). */
export function lean(p: Product): Product {
  const { description: _d, mentorNote: _m, alsoNeed: _a, alsoNeedZh: _z, previousSlugs: _s, ...rest } = p
  return { ...rest, description: '' }
}
