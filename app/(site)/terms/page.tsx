import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/seo'
import LegalPage, { type LegalDoc } from '@/components/legal/LegalPage'

export const metadata: Metadata = pageMetadata({
  path: '/terms',
  title: 'Terms of Sale | Sim Baking House',
  description: 'How ordering works at Sim Baking House: prices, DuitNow QR payment, collecting from our shop in Sungai Ara, and our no returns or refunds policy.',
})

const LAST_UPDATED = '22 December 2026'

const en: LegalDoc = {
  title: 'Terms of Sale',
  sections: [
    {
      heading: 'Orders',
      body: 'You place an order on this website by choosing your items and a pickup time and verifying your WhatsApp number. We check stock and confirm it, and you then pay on your order page. We may cancel an order if stock runs out, a price is clearly wrong, or the payment cannot be verified. If we cancel, we tell you why on WhatsApp and on your order page.',
    },
    {
      heading: 'Prices',
      body: 'Prices are in MYR and include everything you pay us for the items. The total shown at checkout is the amount to pay.',
    },
    {
      heading: 'Payment',
      body: 'Pay by the DuitNow QR shown on your order page, then upload your payment receipt there. We start preparing your order once we have verified the payment.',
    },
    {
      heading: 'Collection',
      body: 'Collect during the pickup slot you chose, at the shop, or send your own courier (e.g. Grab or Lalamove) to collect. We message you on WhatsApp when the order is ready; show the pickup QR on your order page at the counter. Orders not collected within 2 days of the chosen slot may be cancelled. We do not deliver.',
    },
    {
      heading: 'No Returns / No Refunds',
      body: 'All goods sold are non-returnable and non-refundable. Please check your items at collection.',
    },
    {
      heading: 'Food and allergens',
      body: 'Our products may contain or be made near allergens (e.g. wheat, milk, eggs, nuts). Check the label. You are responsible for checking suitability for your needs. Follow storage instructions and expiry dates.',
    },
    {
      heading: 'Our liability',
      body: 'To the extent the law allows, our liability is limited to the price you paid for the item concerned. We are not liable for indirect loss. Nothing in these terms limits any right you have under Malaysian consumer protection law.',
    },
    {
      heading: 'Law',
      body: 'These terms follow the laws of Malaysia.',
    },
  ],
}

export default function TermsPage() {
  return <LegalPage lastUpdated={LAST_UPDATED} en={en} />
}
