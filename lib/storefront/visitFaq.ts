import type { PickupSettings } from '@/lib/pickup'
import { NO_REFUNDS_TEXT } from '@/lib/site'

// The /visit questions. Shown on the page and sent as FAQPage JSON-LD, so
// both always say exactly the same thing. Hours and pickup timing come
// from the shop's settings, so the answers stay true when Sim changes them.

export interface Faq {
  q: string
  a: string
  /** Set for the Bahasa Malaysia question. */
  lang?: 'ms'
}

function minutesText(n: number): string {
  if (n % 60 === 0) return n === 60 ? 'an hour' : `${n / 60} hours`
  return `${n} minutes`
}

export function visitFaqs({ opensAt, closesAt, pickup }: { opensAt: string; closesAt: string; pickup: PickupSettings }): Faq[] {
  return [
    {
      q: 'Where is Sim Baking House?',
      a: 'Tingkat Sungai Ara 1, Sungai Ara, 11900 Bayan Lepas, Pulau Pinang. We are a baking supplies shop serving Sungai Ara, Bayan Lepas, Relau, Bayan Baru, Gelugor and the rest of Penang.',
    },
    {
      q: 'What are your opening hours?',
      a: `We are open daily, ${opensAt} to ${closesAt}. On some days we also open an afternoon pickup session; the checkout shows it when it is on.`,
    },
    {
      q: 'How does ordering and pickup work?',
      a: 'Add what you need to your bag, choose a pickup time and place your order. Once we confirm it, pay by DuitNow QR on your order page and upload the receipt there. The same page shows when your order is ready. Show its pickup QR code at the counter.',
    },
    {
      q: 'How soon can I collect my order?',
      a: `Pickup times come in ${pickup.intervalMinutes}-minute slots during opening hours, starting at least ${minutesText(pickup.bufferMinutes)} after you order. You can also choose a later day, up to ${pickup.daysAhead} days ahead.`,
    },
    {
      q: 'Do you sell cake premix in Penang?',
      a: 'Yes. We stock butter cake, chiffon, red velvet, brownie, muffin and cookie premixes, and kuih premixes such as huat kuih, cai kuih and yam kuih. You can order them online and collect them in Sungai Ara.',
    },
    {
      q: 'Which butter and cream do you carry?',
      a: 'Anchor, Lescure, Flechard, Golden Churn, SCS and Delmon butter, salted and unsalted, plus Anchor and Emborg whipping cream. Stock changes, so the shop page shows what is available today.',
    },
    {
      q: 'Can I return or exchange an item?',
      a: NO_REFUNDS_TEXT,
    },
    {
      q: 'Di mana kedai bahan kek di Bayan Lepas dan Sungai Ara?',
      a: `Sim Baking House ialah kedai bahan kek dan bahan bakeri di Tingkat Sungai Ara 1, Sungai Ara, 11900 Bayan Lepas, Pulau Pinang. Kami buka setiap hari, ${opensAt.replace('AM', 'pagi').replace('PM', 'petang')} hingga ${closesAt.replace('AM', 'pagi').replace('PM', 'petang')}. Pesan dalam talian, bayar dengan DuitNow QR dan ambil di kedai pada masa yang anda pilih.`,
      lang: 'ms',
    },
  ]
}
