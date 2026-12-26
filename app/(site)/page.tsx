import Link from 'next/link'
import Hero from '@/components/home/Hero'
import BakeTiles from '@/components/home/BakeTiles'
import Story from '@/components/home/Story'
import VisitUs from '@/components/home/VisitUs'
import ProductRow from '@/components/products/ProductRow'
import JsonLd from '@/components/seo/JsonLd'
import { getProducts } from '@/lib/server/catalog'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { fetchPromotions } from '@/lib/firebase/promotions'
import { badgeFor } from '@/lib/promotions/engine'
import { frequentlyBoughtIds } from '@/lib/server/frequentlyBought'
import { bakesFor } from '@/lib/storefront/bakes'
import { homePicks, lean } from '@/lib/storefront/picks'
import { pageMetadata, PAGE_SEO } from '@/lib/seo'
import { graph, storeNode, websiteNode } from '@/lib/structuredData'

export const metadata = pageMetadata({ path: '/', ...PAGE_SEO.home })

// Price and stock edits show within 5 minutes.
export const revalidate = 300

/** A shop window, not a shelf: a photo, what to bake, four products, who
 *  Sim is, where the shop is. Everything else lives on /products. */
export default async function Home() {
  const [products, settings, frequent, promotions] = await Promise.all([getProducts().catch(() => []), fetchShopSettings(), frequentlyBoughtIds(), fetchPromotions()])
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
  const onOffer = products.filter((p) => badgeFor(p.id, promotions.promos, today))
  const bakes = bakesFor(products)
  const picks = homePicks(products, { onOffer, frequentIds: frequent, bakes }).map(lean)

  return (
    <main>
      <JsonLd data={graph(storeNode({ opensAt: settings.shopOpensAt, closesAt: settings.shopClosesAt, whatsappNumber: settings.whatsappNumber }), websiteNode())} />
      <Hero />
      <BakeTiles bakes={bakes} />
      {picks.length > 0 && (
        <section className="px-4 sm:px-6 pt-20 lg:pt-32">
          <div className="max-w-shop mx-auto">
            <ProductRow title="Good to start with" products={picks} />
            <p className="mt-10">
              <Link href="/products" prefetch={false} className="inline-flex h-12 items-center whitespace-nowrap rounded-full border border-espresso/25 px-7 text-[16px] text-espresso transition-colors hover:border-espresso" data-testid="home-see-all">
                See all products
              </Link>
            </p>
          </div>
        </section>
      )}
      <Story />
      <VisitUs opensAt={settings.shopOpensAt} closesAt={settings.shopClosesAt} whatsappNumber={settings.whatsappNumber} />
    </main>
  )
}
