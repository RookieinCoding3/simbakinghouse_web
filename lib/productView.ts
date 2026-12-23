import type { Product, PublicSellUnit } from '@/types/product'

// Shop-side reading of a product's sizes and availability. Products that
// aren't managed in the admin behave exactly as before: the manual inStock
// flag decides, and no stock status is ever shown.

export function productAvailability(p: Product): { sellable: boolean; status: 'in_stock' | 'low' | 'out' | 'ask_us' | null } {
  // Stock kept on the SBH Inventory iPad: its availability decides.
  // "Ask us" stays orderable (Sim confirms on WhatsApp).
  // "Ask us" (not counted on the iPad yet) still respects the old manual
  // In-stock switch, so nothing Sim marked out becomes orderable.
  if (p.availability === 'ask_us') return { sellable: p.inStock, status: p.inStock ? 'ask_us' : 'out' }
  if (p.availability) return { sellable: p.availability !== 'out', status: p.availability }
  if (p.managedStock) {
    const status = p.stockStatus ?? 'out'
    return { sellable: status !== 'out', status }
  }
  return { sellable: p.inStock, status: null }
}

/** Sizes sold online. Only priced sizes: a size without a price (set on the
 *  iPad, or saved before prices were required) is simply not offered. */
export function onlineUnits(p: Product): (PublicSellUnit & { priceSen: number })[] {
  const units: PublicSellUnit[] = p.sellUnits
    ? p.sellUnits.filter((u) => u.channel !== 'wholesale')
    : [{ id: 'default', label: '', factorMilli: 1000, priceSen: p.price === undefined ? null : Math.round(p.price * 100), channel: 'both' }]
  return units.filter((u): u is PublicSellUnit & { priceSen: number } => typeof u.priceSen === 'number' && u.priceSen > 0)
}

/** The pack size under a product's name: Sim's "Pack size", else the one
 *  size sold online, else how many sizes there are. */
export function packLabel(p: Product): string {
  if (p.weight) return p.weight
  const units = onlineUnits(p)
  if (units.length === 1) return units[0].label
  return units.length > 1 ? `${units.length} sizes` : ''
}

/** Lowest online price, and whether sizes differ in price ("from RM 3.50"). */
export function priceFrom(p: Product): { priceSen: number; from: boolean } | null {
  const prices = onlineUnits(p).map((u) => u.priceSen)
  if (prices.length === 0) return null
  return { priceSen: Math.min(...prices), from: new Set(prices).size > 1 }
}

export function isBestSeller(p: Product): boolean {
  return p.isBestSeller ?? p.featured
}

/** Shop order: best sellers first, then Sim's display order, then name. */
export function compareForShop(a: Product, b: Product): number {
  const best = Number(isBestSeller(b)) - Number(isBestSeller(a))
  if (best) return best
  const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER
  const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER
  return ao - bo || a.name.localeCompare(b.name)
}

/** "Ask us" (not counted on the iPad yet) shows no badge: it's orderable. */
export const STOCK_LABEL = { in_stock: 'In stock', low: 'Low stock', out: 'Out of stock', ask_us: '' } as const
