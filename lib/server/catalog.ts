import { unstable_cache } from 'next/cache'
import { fetchProducts } from '@/lib/firebase/products'
import type { Product } from '@/types/product'

/**
 * The shop's products for server-rendered pages, read once per 5 minutes
 * and shared by every page (home, shop, categories, ~74 product pages),
 * instead of each page reading the whole catalogue on its own refresh.
 * Dates don't survive the cache, so `updatedAt` comes back separately as
 * ISO text (for the sitemap). A failed read throws and is not cached.
 */
export const getCatalog = unstable_cache(
  async (): Promise<{ products: Product[]; updatedAt: Record<string, string> }> => {
    const all = await fetchProducts()
    const updatedAt: Record<string, string> = {}
    const products = all.map(({ createdAt: _c, updatedAt: u, ...p }) => {
      if (u) updatedAt[p.id] = u.toISOString()
      return p
    })
    return { products, updatedAt }
  },
  ['catalog-v1'],
  { revalidate: 300, tags: ['catalog'] },
)

export async function getProducts(): Promise<Product[]> {
  return (await getCatalog()).products
}
