import ShopMap from '@/components/storefront/ShopMap'
import JsonLd from '@/components/seo/JsonLd'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { pageMetadata, PAGE_SEO } from '@/lib/seo'
import { SHOP_MAPS_URL } from '@/lib/site'
import { ASK_BAKING, waLink } from '@/lib/storefront/ask'
import { visitFaqs } from '@/lib/storefront/visitFaq'
import { graph, storeNode, breadcrumbNode, faqNode } from '@/lib/structuredData'

export const metadata = pageMetadata({ path: '/visit', ...PAGE_SEO.visit })

export const revalidate = 300

export default async function VisitPage() {
  const settings = await fetchShopSettings()
  const faqs = visitFaqs({ opensAt: settings.shopOpensAt, closesAt: settings.shopClosesAt, pickup: settings.pickup })
  const whatsapp = waLink(settings.whatsappNumber, ASK_BAKING)
  return (
    <main className="px-4 sm:px-6 pt-12 pb-20 sm:pt-20">
      <JsonLd
        data={graph(
          storeNode({ opensAt: settings.shopOpensAt, closesAt: settings.shopClosesAt, whatsappNumber: settings.whatsappNumber }),
          breadcrumbNode([
            { name: 'Home', path: '/' },
            { name: 'Visit & pickup', path: '/visit' },
          ]),
          faqNode(faqs),
        )}
      />
      <div className="max-w-shop mx-auto">
        <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl">Visit &amp; pickup</h1>

        <div className="mt-7 lg:mt-10 lg:grid lg:grid-cols-12 lg:gap-6">
        <ShopMap className="h-[22rem] lg:order-2 lg:col-span-8 lg:h-[34rem]" />
        <section className="mt-8 lg:mt-0 lg:col-span-4 space-y-6" aria-label="Address and hours">
          <div>
            <h2 className="text-[13px] text-stone">Address</h2>
            <address className="mt-1 not-italic text-[17px] leading-relaxed text-espresso" data-testid="visit-address">
              Sim Baking House
              <br />
              Tingkat Sungai Ara 1, Sungai Ara
              <br />
              11900 Bayan Lepas, Pulau Pinang
            </address>
          </div>
          <div>
            <h2 className="text-[13px] text-stone">Opening hours</h2>
            <p className="mt-1 text-[17px] text-espresso" data-testid="visit-hours">
              Daily, {settings.shopOpensAt} to {settings.shopClosesAt}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <a href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center whitespace-nowrap rounded-full bg-espresso px-6 text-[15px] text-canvas hover:bg-caramel transition-colors">
              Get directions
            </a>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center whitespace-nowrap rounded-full border border-espresso/20 px-6 text-[15px] text-espresso hover:border-espresso transition-colors">
              WhatsApp
            </a>
          </div>
        </section>
        </div>

        <section className="mt-16 lg:mt-24 max-w-2xl" aria-labelledby="faq-title">
          <h2 id="faq-title" className="font-heading text-espresso text-display-md">
            Questions
          </h2>
          <div className="mt-4 divide-y divide-hairline border-y border-hairline" data-testid="visit-faq">
            {faqs.map((f) => (
              <details key={f.q} className="group" lang={f.lang}>
                <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 py-3 text-[16px] text-espresso [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <svg className="w-4 h-4 shrink-0 text-stone transition-transform group-open:rotate-45" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M8 3v10M3 8h10" />
                  </svg>
                </summary>
                <p className="pb-5 pr-8 text-[15px] leading-relaxed text-stone">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
