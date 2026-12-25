// "What are you baking?": the shop arranged by what a customer wants to
// make. A bake appears only while it has something in stock, and leads to
// /bake/<slug>. Products are matched by name, so renaming one in the admin
// can move it; scripts/unit/bakes.test.ts holds today's names.
import type { Product } from '@/types/product'
import { onlineUnits, productAvailability } from '@/lib/productView'
import { forDisplay, hasPhoto } from './picks'

interface BakeDef {
  slug: string
  label: string
  /** One line under the page's heading. */
  intro: string
  title: string
  description: string
  category: string
  match: RegExp
  not?: RegExp
  /** Whose photo stands for the bake (a product's own), or a fixed one. */
  cover: RegExp | string
  /** What usually goes with it: product names, in order. */
  pantry: string[]
}

const DEFS: BakeDef[] = [
  {
    slug: 'cakes',
    label: 'Cakes',
    intro: 'Butter cake to red velvet. Pick a premix, then the butter and cream to go with it.',
    title: 'Cake Premix, Butter & Cream in Penang | Sim Baking House',
    description: 'Everything for a cake at home: butter cake, chiffon, red velvet and brownie premixes, butter and whipping cream. Order online, collect in Bayan Lepas.',
    category: 'Premix',
    match: /cake|chiffon|red velvet|brownie/i,
    not: /mooncake|muffin|pancake/i,
    cover: /red velvet/i,
    pantry: ['Anchor Unsalted Butter', 'Anchor UHT Whipping Cream 200mL', 'Icing Sugar 500g', 'French Vanilla', 'SCS Unsalted', 'Emborg Whipping Cream 1L', 'Castor Sugar 500g', 'Vanilla Flavour'],
  },
  {
    slug: 'kuih',
    label: 'Kuih',
    intro: 'Huat kuih for good luck, yam kuih and cai kuih for tea, and jelly mooncakes.',
    title: 'Kuih Premix: Huat, Yam & Cai Kuih, Penang | Sim Baking House',
    description: 'Huat kuih, yam kuih, cai kuih and jelly mooncake premixes, with colouring and alkaline water. Order online, collect in Sungai Ara, Bayan Lepas, Penang.',
    category: 'Premix',
    match: /kuih|mooncake/i,
    cover: /^huat kuih/i,
    pantry: ['Pink Rose Colour', 'Rose Flour', 'Alkaline Water', 'Brown Sugar 500g', 'Lemon Yellow Colour', 'Green Apple', 'Orange Colour'],
  },
  {
    slug: 'cookies',
    label: 'Cookies',
    intro: 'For the biscuit tin, the open house, or just this afternoon.',
    title: 'Cookie & Biscuit Premix in Penang | Sim Baking House',
    description: 'Cookie, biscuit and German cookie premixes, with butter, sugar and vanilla to go with them. Order online and collect at our shop in Bayan Lepas, Penang.',
    category: 'Premix',
    match: /cookie|biscuit/i,
    cover: /biscuit/i,
    pantry: ['Golden churn', 'SCS Unsalted', 'Castor Sugar 500g', 'French Vanilla', 'Icing Sugar 500g', 'Lescure (Unsalted)', 'Coffee Paste'],
  },
  {
    slug: 'waffles-muffins',
    label: 'Waffles & muffins',
    intro: 'Pancakes, waffles, muffins and cream puffs, for a slow morning.',
    title: 'Waffle, Muffin & Pancake Premix, Penang | Sim Baking House',
    description: 'Waffle, pancake, muffin and cream puff premixes for breakfast and tea, with butter and cream. Order online, collect at our shop in Bayan Lepas, Penang.',
    category: 'Premix',
    match: /waffle|muffin|pancake|belgium|cream puff/i,
    cover: /^muffin \(original\)/i,
    pantry: ['Anchor Salted', 'Anchor UHT Whipping Cream 200mL', 'Icing Sugar 500g', 'Golden churn', 'Emborg Whipping Cream 200mL', 'Vanilla Flavour', 'Brown Sugar 500g'],
  },
  {
    slug: 'bread-pau',
    label: 'Bread & pau',
    intro: 'Strong flour for loaves, fine white flour for pau.',
    title: 'Bread & Pau Flour in Penang | Sim Baking House',
    description: 'High-protein and Japanese bread flour, pau flour and whole wheat, with butter and sugar for the dough. Order online and collect in Bayan Lepas, Penang.',
    category: 'Flours and Grains',
    match: /bread|pau\b|whole wheat/i,
    cover: '/images/bakes/dough.jpg',
    pantry: ['Active Dry Yeast', 'Anchor Unsalted Butter', 'Castor Sugar 500g', 'Lescure Salted', 'Daisy Margarine', 'Brown Sugar 500g', 'SCS Salted'],
  },
]

export interface Bake {
  slug: string
  label: string
  intro: string
  title: string
  description: string
  cover: string
  main: Product[]
  pantry: Product[]
}

const buyable = (p: Product) => productAvailability(p).sellable && onlineUnits(p).length > 0
const byName = (products: Product[], start: string) => products.find((p) => p.name.toLowerCase().startsWith(start.toLowerCase()))

export function bakesFor(products: Product[]): Bake[] {
  const out: Bake[] = []
  for (const d of DEFS) {
    const main = forDisplay(products.filter((p) => p.category === d.category && d.match.test(p.name) && !d.not?.test(p.name)))
    if (!main.some(buyable)) continue
    const { cover } = d
    const photo = typeof cover === 'string' ? cover : (main.find((p) => hasPhoto(p) && cover.test(p.name)) ?? main.find(hasPhoto))?.imageUrl
    if (!photo) continue
    const pantry = d.pantry.map((n) => byName(products, n)).filter((p): p is Product => !!p && buyable(p) && hasPhoto(p))
    out.push({ slug: d.slug, label: d.label, intro: d.intro, title: d.title, description: d.description, cover: photo, main, pantry })
  }
  return out
}

/** The bake a product belongs to, for "Goes well with" on its page. */
export function bakeOf(products: Product[], product: Product): Bake | undefined {
  return bakesFor(products).find((b) => b.main.some((p) => p.id === product.id))
}

export interface BakeSet {
  id: string
  title: string
  line: string
  items: Product[]
  totalSen: number
}

const SETS: { id: string; title: string; line: string; items: string[] }[] = [
  { id: 'brownies', title: 'Brownies, with cream', line: 'Dark fudge brownie, a little vanilla, whipped cream.', items: ['Fudge Brownie Cake', 'Anchor UHT Whipping Cream 200mL', 'French Vanilla'] },
  { id: 'kuih-tea', title: 'A kuih table', line: 'Three kuih for one long afternoon tea.', items: ['Easy Huat Kuih', 'Yam Kuih', 'Cai Kuih'] },
  { id: 'sunday-pancakes', title: 'Sunday pancakes', line: 'A tall stack, good butter, cream on top.', items: ['Pancake', 'Golden churn (250g)', 'Emborg Whipping Cream 200mL'] },
]

/** Ready-made sets, only when every item can be added with one tap. */
export function setsFor(products: Product[]): BakeSet[] {
  return SETS.flatMap((s) => {
    const items = s.items.map((n) => byName(products, n)).filter((p): p is Product => !!p && buyable(p) && hasPhoto(p) && onlineUnits(p).length === 1)
    if (items.length !== s.items.length) return []
    return [{ id: s.id, title: s.title, line: s.line, items, totalSen: items.reduce((n, p) => n + onlineUnits(p)[0].priceSen, 0) }]
  })
}
