import Hero from '@/components/home/Hero'
import ShopGrid from '@/components/home/ShopGrid'
import BrandNote from '@/components/home/BrandNote'
import JsonLd from '@/components/seo/JsonLd'
import { getProducts } from '@/lib/server/catalog'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { fetchPromotions } from '@/lib/firebase/promotions'
import { badgeFor } from '@/lib/promotions/engine'
import { frequentlyBoughtIds } from '@/lib/server/frequentlyBought'
import { populatedCategories } from '@/lib/storefront/categories'
import { acrossAisles, favourites, lean, forDisplay } from '@/lib/storefront/picks'
import { productAvailability } from '@/lib/productView'
import { pageMetadata, PAGE_SEO } from '@/lib/seo'
import { graph, storeNode, websiteNode } from '@/lib/structuredData'

export const metadata = pageMetadata({ path: '/', ...PAGE_SEO.home })

// Price and stock edits show within 5 minutes.
export const revalidate = 300

/** One quiet page: a headline and search, the shop's aisles, how to order. */
export default async function Home() {
  const [products, settings, frequent, promotions] = await Promise.all([getProducts().catch(() => []), fetchShopSettings(), frequentlyBoughtIds(), fetchPromotions()])
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
  const offerIds = products.filter((p) => productAvailability(p).sellable && badgeFor(p.id, promotions.promos, today)).map((p) => p.id)
  // What customers really like comes first, then the shop's own order.
  const loved = favourites(products, frequent)
  const list = [...loved, ...acrossAisles(forDisplay(products).filter((p) => !loved.includes(p)))].map(lean)

  return (
    <main>
      <JsonLd data={graph(storeNode({ opensAt: settings.shopOpensAt, closesAt: settings.shopClosesAt, whatsappNumber: settings.whatsappNumber }), websiteNode())} />
      <Hero />
      <ShopGrid products={list} categories={populatedCategories(products)} offerIds={offerIds} />
      <BrandNote opensAt={settings.shopOpensAt} closesAt={settings.shopClosesAt} whatsappNumber={settings.whatsappNumber} />
    </main>
  )
}
