import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'
import { getCatalog } from '@/lib/server/catalog'
import { populatedCategories } from '@/lib/storefront/categories'
import { bakesFor } from '@/lib/storefront/bakes'
import { productPath } from '@/lib/storefront/paths'

// Rebuilt with the catalogue (every 5 minutes at most): fixed pages, every
// category that has products, and every product on sale.
export const revalidate = 300

type Entry = MetadataRoute.Sitemap[number]

export default async function sitemap(): Promise<Entry[]> {
  const now = new Date()
  const fixed: Entry[] = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/products`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/visit`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ]
  try {
    const { products, updatedAt } = await getCatalog()
    const latest = (ids: string[]) => {
      const times = ids.map((id) => updatedAt[id]).filter(Boolean).sort()
      return times.length ? new Date(times[times.length - 1]) : now
    }
    const categories: Entry[] = populatedCategories(products).map((c) => ({
      url: `${SITE_URL}/category/${c.slug}`,
      lastModified: latest(products.filter((p) => p.category === c.name).map((p) => p.id)),
      changeFrequency: 'weekly',
      priority: 0.8,
    }))
    const bakes: Entry[] = bakesFor(products).map((b) => ({
      url: `${SITE_URL}/bake/${b.slug}`,
      lastModified: latest(b.main.map((p) => p.id)),
      changeFrequency: 'weekly',
      priority: 0.8,
    }))
    const items: Entry[] = products.map((p) => ({
      url: `${SITE_URL}${productPath(p)}`,
      lastModified: updatedAt[p.id] ? new Date(updatedAt[p.id]) : now,
      changeFrequency: 'weekly',
      priority: 0.7,
      ...(p.imageUrl.startsWith('http') && { images: [p.imageUrl] }),
    }))
    return [...fixed, ...categories, ...bakes, ...items]
  } catch {
    // A failed catalogue read still serves the fixed pages.
    return fixed
  }
}
