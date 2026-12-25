import type { Product } from '@/types/product'
import { bakesFor } from './bakes'
import { populatedCategories } from './categories'

export interface ShopNav {
  total: number
  bakes: { label: string; href: string; cover: string }[]
  aisles: { label: string; href: string; count: number }[]
}

/** What the header and the menu link to: only places that have products. */
export function shopNav(products: Product[]): ShopNav {
  return {
    total: products.length,
    bakes: bakesFor(products).map((b) => ({ label: b.label, href: `/bake/${b.slug}`, cover: b.cover })),
    aisles: populatedCategories(products).map((c) => ({ label: c.label, href: `/category/${c.slug}`, count: products.filter((p) => p.category === c.name).length })),
  }
}
