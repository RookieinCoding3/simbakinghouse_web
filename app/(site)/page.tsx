import Hero from '@/components/home/Hero'
import SignaturePicks from '@/components/home/SignaturePicks'
import PantryGrid from '@/components/home/PantryGrid'
import BrandNote from '@/components/home/BrandNote'
import JsonLd from '@/components/seo/JsonLd'
import { getProducts } from '@/lib/server/catalog'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { frequentlyBoughtIds } from '@/lib/server/frequentlyBought'
import { populatedCategories } from '@/lib/storefront/categories'
import { pickSignature, lean, forDisplay } from '@/lib/storefront/picks'
import { pageMetadata, PAGE_SEO } from '@/lib/seo'
import { graph, storeNode, websiteNode } from '@/lib/structuredData'

export const metadata = pageMetadata({ path: '/', ...PAGE_SEO.home })

// Price and stock edits show within 5 minutes.
export const revalidate = 300

export default async function Home() {
  const [products, settings, frequent] = await Promise.all([getProducts().catch(() => []), fetchShopSettings(), frequentlyBoughtIds()])
  const picks = pickSignature(products, frequent)
  const pickIds = new Set(picks.map((p) => p.id))
  return (
    <main>
      <JsonLd data={graph(storeNode({ opensAt: settings.shopOpensAt, closesAt: settings.shopClosesAt, whatsappNumber: settings.whatsappNumber }), websiteNode())} />
      <Hero />
      <SignaturePicks products={picks} />
      <PantryGrid products={forDisplay(products.filter((p) => !pickIds.has(p.id))).map(lean)} categories={populatedCategories(products)} />
      <BrandNote opensAt={settings.shopOpensAt} closesAt={settings.shopClosesAt} whatsappNumber={settings.whatsappNumber} />
    </main>
  )
}
