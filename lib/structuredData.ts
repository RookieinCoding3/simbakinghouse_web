import type { Product } from '@/types/product'
import { absoluteUrl, SITE_URL, SHOP_MAPS_URL, CONTACT_PHONE_E164, CONTACT_EMAIL, CONTACT_WHATSAPP_URL } from '@/lib/site'
import { productAvailability, onlineUnits } from '@/lib/productView'

// schema.org JSON-LD, rendered server-side by <JsonLd /> (components/seo).
// Nodes link by @id, so the shop is described once and products point at it.

export const STORE_ID = `${SITE_URL}/#store`
export const WEBSITE_ID = `${SITE_URL}/#website`

/** The shop's pin on Google Maps (same place as SHOP_MAPS_URL). */
export const SHOP_GEO = { latitude: 5.3236612, longitude: 100.2703337 }

export const AREAS_SERVED = ['Sungai Ara', 'Bayan Lepas', 'Relau', 'Gelugor', 'Bayan Baru', 'Penang']

const SAME_AS = ['https://www.instagram.com/sim_baking_house/', 'https://www.facebook.com/p/Sim-Baking-House-100057442848182/']

/** "6:30 AM" -> "06:30"; null when it can't be read. */
export function to24h(display: string): string | null {
  const m = display.trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp])\.?[Mm]\.?$/)
  if (!m) return null
  let h = Number(m[1]) % 12
  if (m[3].toLowerCase() === 'p') h += 12
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

const imageUrl = (p: Product) => (p.imageUrl.startsWith('http') ? p.imageUrl : absoluteUrl(p.imageUrl))

export function storeNode({ opensAt, closesAt, whatsappNumber }: { opensAt: string; closesAt: string; whatsappNumber?: string }) {
  const opens = to24h(opensAt)
  const closes = to24h(closesAt)
  const whatsapp = whatsappNumber ? `https://wa.me/${whatsappNumber}` : CONTACT_WHATSAPP_URL
  return {
    '@type': ['Store', 'LocalBusiness'],
    '@id': STORE_ID,
    name: 'Sim Baking House',
    url: SITE_URL,
    description:
      'Baking supplies shop in Sungai Ara, Bayan Lepas, Penang: cake and kuih premixes, butter and whipping cream, flour, sugar, yeast, colours and flavours. Order online and collect at the shop.',
    image: absoluteUrl('/brand/og.png'),
    logo: absoluteUrl('/brand/logo-lockup-lg.png'),
    telephone: CONTACT_PHONE_E164,
    email: CONTACT_EMAIL,
    priceRange: 'RM',
    currenciesAccepted: 'MYR',
    paymentAccepted: 'DuitNow QR, Cash',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Tingkat Sungai Ara 1, Sungai Ara',
      addressLocality: 'Bayan Lepas',
      addressRegion: 'Pulau Pinang',
      postalCode: '11900',
      addressCountry: 'MY',
    },
    geo: { '@type': 'GeoCoordinates', ...SHOP_GEO },
    hasMap: SHOP_MAPS_URL,
    ...(opens &&
      closes && {
        openingHoursSpecification: [
          {
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
            opens,
            closes,
          },
        ],
      }),
    areaServed: AREAS_SERVED.map((name) => ({ '@type': 'Place', name })),
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      telephone: CONTACT_PHONE_E164,
      url: whatsapp,
    },
    sameAs: SAME_AS,
  }
}

export function websiteNode() {
  return { '@type': 'WebSite', '@id': WEBSITE_ID, url: SITE_URL, name: 'Sim Baking House', inLanguage: 'en-MY', publisher: { '@id': STORE_ID } }
}

function availabilityUrl(p: Product): string {
  const { sellable, status } = productAvailability(p)
  if (!sellable) return 'https://schema.org/OutOfStock'
  return status === 'low' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock'
}

/** Product + Offer (or AggregateOffer for several sizes). Prices are the
 *  shop's live online prices; a product with none gets no offer at all. */
export function productNode(p: Product, url: string, description: string) {
  const prices = onlineUnits(p).map((u) => u.priceSen / 100)
  const base = {
    '@type': 'Product',
    '@id': `${url}#product`,
    name: p.name,
    description,
    image: [imageUrl(p)],
    url,
    category: p.category,
    ...(p.code && { sku: p.code }),
  }
  if (prices.length === 0) return base
  const common = {
    priceCurrency: 'MYR',
    availability: availabilityUrl(p),
    itemCondition: 'https://schema.org/NewCondition',
    url,
    seller: { '@id': STORE_ID },
  }
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  return {
    ...base,
    offers:
      prices.length === 1
        ? { '@type': 'Offer', price: low.toFixed(2), ...common }
        : { '@type': 'AggregateOffer', lowPrice: low.toFixed(2), highPrice: high.toFixed(2), offerCount: prices.length, ...common },
  }
}

export function breadcrumbNode(trail: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: absoluteUrl(t.path) })),
  }
}

/** A list of product pages (shop and category pages); each product's full
 *  details live on its own page. */
export function itemListNode(name: string, items: { name: string; path: string }[]) {
  return {
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: absoluteUrl(it.path) })),
  }
}

/** Must match the questions and answers shown on the page, word for word. */
export function faqNode(faqs: { q: string; a: string }[]) {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
}

export function graph(...nodes: object[]) {
  return { '@context': 'https://schema.org', '@graph': nodes }
}
