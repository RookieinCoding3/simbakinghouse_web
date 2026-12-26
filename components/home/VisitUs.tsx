import Link from 'next/link'
import ShopMap from '@/components/storefront/ShopMap'
import { SHOP_MAPS_URL } from '@/lib/site'
import { ASK_BAKING, waLink } from '@/lib/storefront/ask'

/** The closing section: where, when and how, beside the map. */
export default function VisitUs({ opensAt, closesAt, whatsappNumber }: { opensAt: string; closesAt: string; whatsappNumber: string }) {
  const link = 'inline-flex min-h-[44px] items-center whitespace-nowrap text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-espresso'
  return (
    <section className="px-4 sm:px-6 py-20 lg:py-32" aria-labelledby="visit-title" data-testid="how-to-order">
      <div className="max-w-shop mx-auto lg:grid lg:grid-cols-12 lg:gap-6 lg:items-center">
        <div className="lg:col-span-4">
          <h2 id="visit-title" className="font-heading text-espresso text-display-lg lg:text-[3.5rem]">
            Visit us
          </h2>
          <address className="mt-5 not-italic text-[17px] leading-relaxed text-espresso">
            Tingkat Sungai Ara 1
            <br />
            11900 Bayan Lepas, Penang
          </address>
          <p className="mt-1 text-[17px] text-espresso" data-testid="hours-badge">
            Daily, {opensAt} to {closesAt}
          </p>
          <p className="mt-4 text-[16px] text-stone">Order online, pay by DuitNow QR, collect here.</p>
          <div className="mt-4 flex flex-wrap gap-x-6 text-[16px]">
            <a href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer" className={link}>
              Get directions
            </a>
            <Link href="/visit" prefetch={false} className={link}>
              How pickup works
            </Link>
            <a href={waLink(whatsappNumber, ASK_BAKING)} target="_blank" rel="noopener noreferrer" className={link}>
              WhatsApp
            </a>
          </div>
        </div>
        <ShopMap className="mt-8 h-[22rem] lg:mt-0 lg:col-span-8 lg:h-[32rem]" />
      </div>
    </section>
  )
}
