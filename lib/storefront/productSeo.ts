import type { Product } from '@/types/product'
import { categoryInfo } from './categories'

// Per-product search copy, made from what Sim wrote: titles within 60
// characters, descriptions within 145–155 (scripts/unit/seo.test.ts).

const BRAND = 'Sim Baking House'

export function productTitle(p: Product): string {
  for (const t of [`${p.name}, Penang | ${BRAND}`, `${p.name} | ${BRAND}`]) if (t.length <= 60) return t
  return `${p.name.slice(0, 60 - BRAND.length - 4).trim()}… | ${BRAND}`
}

/** Sim's own words: the tagline, else the description. */
export function productSummary(p: Product): string {
  return (p.tagline || p.description || '').replace(/\s+/g, ' ').trim()
}

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 0)).replace(/[,;:.\s]+$/, '')}…`
}

// Longest first; several lengths, so whole sentences usually fit.
const ENDINGS = [
  ' Order online from Sim Baking House, Bayan Lepas, Penang, and collect at a time you choose.',
  ' Order online and collect at Sim Baking House in Sungai Ara, Bayan Lepas, Penang.',
  ' Order online, collect at Sim Baking House in Sungai Ara, Penang.',
  ' Order online and collect at Sim Baking House, Sungai Ara, Penang.',
  ' Collect at Sim Baking House in Sungai Ara, Penang.',
  ' Collect at Sim Baking House, Penang.',
]

export function productDescription(p: Product): string {
  const cat = categoryInfo(p.category).label.toLowerCase()
  const lead = productSummary(p) || `${p.name}, from our ${cat} range.`
  // Whole sentences first; a sentence cut short only when none fit.
  const sentences = lead.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g)?.map((x) => x.trim()) ?? [lead]
  for (const cut of [false, true]) {
    for (const end of ENDINGS) {
      const room = 155 - end.length
      let text = ''
      if (cut) text = cutAtWord(lead, room)
      else for (const s of sentences) if (`${text} ${s}`.trim().length <= room) text = `${text} ${s}`.trim(); else break
      const candidate = `${text}${end}`
      if (text && candidate.length >= 145 && candidate.length <= 155) return candidate
    }
  }
  // A short text: add plain facts (never claims) until it reaches 145.
  let out = lead.replace(/\.?$/, '.')
  const facts = [
    ` ${p.name} from Sim Baking House in Sungai Ara, Bayan Lepas, Penang.`,
    ' Order online, pay by DuitNow QR and collect at the shop at a time you choose.',
    ` Find it with our ${cat} in the shop.`,
  ]
  for (const f of facts) if (out.length < 145) out += f
  return cutAtWord(out, 155)
}
