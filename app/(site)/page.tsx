import Hero from '@/components/home/Hero'
import BakeSets from '@/components/home/BakeSets'
import ProductRail from '@/components/home/ProductRail'
import BrandNote from '@/components/home/BrandNote'
import JsonLd from '@/components/seo/JsonLd'
import { getProducts } from '@/lib/server/catalog'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { fetchPromotions } from '@/lib/firebase/promotions'
import { badgeFor } from '@/lib/promotions/engine'
import { frequentlyBoughtIds } from '@/lib/server/frequentlyBought'
import { populatedCategories } from '@/lib/storefront/categories'
import { bakesFor, setsFor } from '@/lib/storefront/bakes'
import { favourites, lean, forDisplay } from '@/lib/storefront/picks'
import { productAvailability } from '@/lib/productView'
import { pageMetadata, PAGE_SEO } from '@/lib/seo'
import { graph, storeNode, websiteNode } from '@/lib/structuredData'
import { cn } from '@/lib/utils/cn'

export const metadata = pageMetadata({ path: '/', ...PAGE_SEO.home })

// Price and stock edits show within 5 minutes.
export const revalidate = 300

const PER_AISLE = 8

/** A walk through the whole shop: what are you baking, what's on offer,
 *  ready-made sets, then every aisle in turn. */
export default async function Home() {
  const [products, settings, frequent, promotions] = await Promise.all([getProducts().catch(() => []), fetchShopSettings(), frequentlyBoughtIds(), fetchPromotions()])
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
  const onOffer = products.filter((p) => productAvailability(p).sellable && badgeFor(p.id, promotions.promos, today)).map(lean)
  const loved = favourites(products, frequent).map(lean)
  const categories = populatedCategories(products)

  return (
    <main>
      <JsonLd data={graph(storeNode({ opensAt: settings.shopOpensAt, closesAt: settings.shopClosesAt, whatsappNumber: settings.whatsappNumber }), websiteNode())} />
      <Hero bakes={bakesFor(products).map((b) => ({ ...b, main: b.main.map(lean), pantry: [] }))} total={products.length} />
      {onOffer.length > 0 && (
        <Band>
          <ProductRail title="On offer now" products={onOffer} />
        </Band>
      )}
      {loved.length >= 3 && (
        <Band>
          <ProductRail title="Our customers’ favourites" products={loved} />
        </Band>
      )}
      <BakeSets sets={setsFor(products).map((s) => ({ ...s, items: s.items.map(lean) }))} />
      {categories.map((c, i) => {
        const items = forDisplay(products.filter((p) => p.category === c.name))
        return (
          <Band key={c.slug} tone={i % 2 === 1}>
            <ProductRail title={c.heading} intro={c.intro} href={`/category/${c.slug}`} linkLabel={`See all ${items.length} in ${c.label.toLowerCase()}`} products={items.slice(0, PER_AISLE).map(lean)} />
          </Band>
        )
      })}
      <BrandNote opensAt={settings.shopOpensAt} closesAt={settings.shopClosesAt} whatsappNumber={settings.whatsappNumber} />
    </main>
  )
}

function Band({ tone = false, children }: { tone?: boolean; children: React.ReactNode }) {
  return (
    <section className={cn('px-4 sm:px-6 py-12 sm:py-16', tone && 'bg-studio')}>
      <div className="max-w-shop mx-auto">{children}</div>
    </section>
  )
}
