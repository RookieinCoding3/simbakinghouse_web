import HeroSection from '@/components/sections/HeroSection'
import BestSellersSection from '@/components/sections/BestSellersSection'
import HowToOrderSection from '@/components/sections/HowToOrderSection'
import VisitSection from '@/components/sections/VisitSection'
import { fetchProducts } from '@/lib/firebase/products'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { frequentlyBoughtIds } from '@/lib/server/frequentlyBought'
import { isBestSeller, productAvailability } from '@/lib/productView'
import { pageMetadata } from '@/lib/seo'
import type { Product } from '@/types/product'

export const metadata = pageMetadata({ path: '/' })

// Same refresh as the shop page: price/stock edits show within 5 minutes.
export const revalidate = 300

const BEST_SELLER_COUNT = 8

const hasPhoto = (p: Product) => !!p.imageUrl && !p.imageUrl.includes('placeholder')

/** Sim's flagged best sellers first (in her order), then the most-ordered
 *  products of the last 90 days, in stock only, up to 8. While there is
 *  little order history yet, it is topped up with in-stock products that
 *  have a photo, and titled "Popular picks" instead of "Best sellers". */
function pickBestSellers(products: Product[], frequent: string[]): { products: Product[]; title: string } {
  const sellable = products.filter((p) => productAvailability(p).sellable)
  const picked = sellable.filter(isBestSeller)
  const byId = new Map(sellable.map((p) => [p.id, p]))
  for (const id of frequent) {
    if (picked.length >= BEST_SELLER_COUNT) break
    const p = byId.get(id)
    if (p && !picked.includes(p)) picked.push(p)
  }
  if (picked.length >= 4) return { products: picked.slice(0, BEST_SELLER_COUNT), title: 'Best sellers' }
  for (const p of sellable.filter(hasPhoto)) {
    if (picked.length >= BEST_SELLER_COUNT) break
    if (!picked.includes(p)) picked.push(p)
  }
  return { products: picked, title: 'Popular picks' }
}

export default async function Home() {
  const [products, settings, frequent] = await Promise.all([fetchProducts().catch(() => []), fetchShopSettings(), frequentlyBoughtIds()])
  return (
    <main>
      <HeroSection opensAt={settings.shopOpensAt} closesAt={settings.shopClosesAt} />
      <BestSellersSection {...pickBestSellers(products, frequent)} />
      <HowToOrderSection />
      <VisitSection openingHours={settings.openingHours} whatsappNumber={settings.whatsappNumber} />
    </main>
  )
}
