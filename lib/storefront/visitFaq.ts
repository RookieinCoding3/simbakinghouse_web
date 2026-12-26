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
      q: 'How does pickup work?',
      a: 'Add to your bag, choose a pickup time and place your order. Once we confirm, pay by DuitNow QR on your order page. Show the pickup QR code at the counter.',
    },
    {
      q: 'How soon can I collect?',
      a: `We are open daily, ${opensAt} to ${closesAt}. Choose from ${pickup.intervalMinutes}-minute slots, at least ${minutesText(pickup.bufferMinutes)} after you order and up to ${pickup.daysAhead} days ahead. Some days have an afternoon session too.`,
    },
    {
      q: 'Do you sell cake premix in Penang?',
      a: 'Yes. Butter cake, chiffon, red velvet, brownie, muffin and cookie premixes, and kuih premixes such as huat kuih, cai kuih and yam kuih.',
    },
    {
      q: 'Which butter and cream do you sell?',
      a: 'Anchor, Lescure, Flechard, Golden Churn, SCS and Delmon butter, plus Anchor and Emborg whipping cream. The shop page shows what is available today.',
    },
    {
      q: 'Can I return an item?',
      a: NO_REFUNDS_TEXT,
    },
    {
      q: 'Di mana kedai bahan kek di Bayan Lepas dan Sungai Ara?',
      a: `Sim Baking House ialah kedai bahan kek dan bahan bakeri di Tingkat Sungai Ara 1, Sungai Ara, 11900 Bayan Lepas, Pulau Pinang. Kami buka setiap hari, ${opensAt.replace('AM', 'pagi').replace('PM', 'petang')} hingga ${closesAt.replace('AM', 'pagi').replace('PM', 'petang')}. Pesan dalam talian, bayar dengan DuitNow QR dan ambil di kedai pada masa yang anda pilih.`,
      lang: 'ms',
    },
  ]
}
