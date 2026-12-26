// The storefront redesign's pure logic: search copy lengths, web
// addresses, Signature Picks, "Goes well with", the /visit FAQ and the
// JSON-LD nodes.
import { PAGE_SEO } from '../../lib/seo'
import { categoryInfo, populatedCategories, CATEGORY_ORDER } from '../../lib/storefront/categories'
import { slugify, assignSlugs, isValidSlug } from '../../lib/storefront/slug'
import { productTitle, productDescription } from '../../lib/storefront/productSeo'
import { pickSignature, oneLine, lean } from '../../lib/storefront/picks'
import { suggestFor } from '../../lib/storefront/suggest'
import { visitFaqs } from '../../lib/storefront/visitFaq'
import { storeNode, productNode, to24h, faqNode, SHOP_GEO } from '../../lib/structuredData'
import { DEFAULT_PICKUP } from '../../lib/pickup'
import type { Product } from '../../types/product'
import { chosenFor, readGoesWith } from '../../lib/storefront/goesWith'
import { askBigger, askOrder, askProduct, askSoldOut, waLink } from '../../lib/storefront/ask'
import { test, eq, ok, done } from './harness'

const fits = (t: string, d: string, what: string) => {
  ok(t.length <= 60, `${what} title is ${t.length} characters: ${t}`)
  ok(d.length >= 145 && d.length <= 155, `${what} description is ${d.length} characters: ${d}`)
}

function product(over: Partial<Product> & { id: string; name: string }): Product {
  return {
    description: '',
    imageUrl: `https://firebasestorage.googleapis.com/x/${over.id}.jpg`,
    category: 'Premix',
    featured: false,
    inStock: true,
    sellUnits: [{ id: 'default', label: '500 g', factorMilli: 1000, priceSen: 990, channel: 'both' }],
    ...over,
  }
}

test('fixed pages and every category: title ≤ 60, description 145–155', () => {
  for (const [k, v] of Object.entries(PAGE_SEO)) fits(v.title, v.description, k)
  for (const name of [...CATEGORY_ORDER, 'Packaging', 'Spices & Seasonings']) {
    const c = categoryInfo(name)
    fits(c.title, c.description, name)
    ok(isValidSlug(c.slug), `${name} slug ${c.slug}`)
  }
})

test('only categories with products get a tab and a page, core aisles first', () => {
  const cats = populatedCategories([{ category: 'Sugar & Sweeteners' }, { category: 'Premix' }, { category: 'Packaging' }, { category: 'Premix' }])
  eq(
    cats.map((c) => c.slug),
    ['premix', 'sugar', 'packaging'],
  )
  ok(!cats.some((c) => c.slug === 'chocolate-cocoa'), 'empty category listed')
})

test('slugs: readable, stable, unique; a saved slug always wins', () => {
  eq(slugify('Bread Flour (High Protein)'), 'bread-flour-high-protein')
  eq(slugify('Nuts, Seeds, & Dried Fruits'), 'nuts-seeds-and-dried-fruits')
  eq(slugify('Crème brûlée'), 'creme-brulee')
  const a = assignSlugs([
    { id: 'zz9', name: 'Brown Sugar' },
    { id: 'aa1', name: 'Brown Sugar' },
    { id: 'kk5', name: 'Renamed Butter', slug: 'anchor-unsalted-butter' },
  ])
  eq(a.get('aa1'), 'brown-sugar') // lower id keeps the plain slug, whatever the list order
  eq(a.get('zz9'), 'brown-sugar-zz9')
  eq(a.get('kk5'), 'anchor-unsalted-butter') // renamed, same address
  const b = assignSlugs([
    { id: 'aa1', name: 'Brown Sugar' },
    { id: 'zz9', name: 'Brown Sugar' },
  ])
  eq(b.get('zz9'), 'brown-sugar-zz9')
})

test('product titles and descriptions fit, for long, short and empty texts', () => {
  const cases = [
    product({ id: 'a', name: 'Butter Cake Premix', description: "There's nothing more comforting than a slice of rich, moist butter cake. Our premium premix helps you bake this timeless favourite to perfection every time. Achieve a beautifully golden crust." }),
    product({ id: 'b', name: 'Active Dry Yeast', description: '' }),
    product({ id: 'c', name: 'Yam Kuih', description: 'Soft.' }),
    product({ id: 'd', name: 'Japan Bread Flour Pan Syokunin Extra Long Product Name Here', description: 'High protein flour for soft, tall loaves.' }),
    product({ id: 'e', name: 'Castor Sugar 1kg', tagline: 'Fine sugar that dissolves fast into sponge and meringue.', description: 'x'.repeat(400) }),
  ]
  for (const p of cases) fits(productTitle(p), productDescription(p), p.name)
  ok(!productDescription(cases[0]).includes('  '), 'double space')
  ok(productDescription(cases[4]).startsWith('Fine sugar'), 'tagline first')
})

test('Signature Picks: Sim’s picks, then best sellers, then most ordered; in stock with a photo; 3 at most', () => {
  const ps = [
    product({ id: '1', name: 'A' }),
    product({ id: '2', name: 'B', isBestSeller: true }),
    product({ id: '3', name: 'C', isSpotlight: true }),
    product({ id: '4', name: 'D', isSpotlight: true, inStock: false }),
    product({ id: '5', name: 'E', isSpotlight: true, imageUrl: '/images/placeholder-product.jpg' }),
    product({ id: '6', name: 'F' }),
  ]
  eq(
    pickSignature(ps, ['6']).map((p) => p.id),
    ['3', '2', '6'],
  )
  eq(oneLine(product({ id: 'x', name: 'X', description: 'First sentence here. Second one.' })), 'First sentence here.')
  eq(lean(product({ id: 'x', name: 'X', description: 'long', alsoNeed: 'eggs' })).description, '')
})

test('Goes well with: bought-together first, then the same aisle; never in the bag, out of stock or multi-size; 2 at most', () => {
  const ps = [
    product({ id: 'cake', name: 'Butter Cake Premix', category: 'Premix' }),
    product({ id: 'butter', name: 'Anchor Unsalted Butter', category: 'Dairy Products' }),
    product({ id: 'out', name: 'Gone', category: 'Premix', inStock: false }),
    product({
      id: 'sizes',
      name: 'Two sizes',
      category: 'Premix',
      sellUnits: [
        { id: 'a', label: '1 kg', factorMilli: 1000, priceSen: 900, channel: 'both' },
        { id: 'b', label: '5 kg', factorMilli: 5000, priceSen: 4000, channel: 'both' },
      ],
    }),
    product({ id: 'muffin', name: 'Muffin Premix', category: 'Premix', isBestSeller: true }),
    product({ id: 'red', name: 'Red Velvet', category: 'Premix' }),
  ]
  eq(
    suggestFor(['cake'], ps, { cake: ['out', 'butter', 'cake'] }).map((p) => p.id),
    ['butter', 'muffin'],
  )
  // Sim's own choices win; sold out, deleted and itself drop out.
  const own = ps.map((x) => (x.id === 'cake' ? { ...x, goesWith: ['gone', 'out', 'cake', 'red', 'sizes'] } : x))
  eq(chosenFor(own[0], own).map((x) => x.id), ['red', 'sizes'])
  eq(suggestFor(['cake'], own, { cake: ['butter'] }).map((x) => x.id), ['red', 'butter'])
  eq(readGoesWith(['a', 'a', '../x', 7, 'b', 'c', 'd', 'e']), ['a', 'b', 'c', 'd'])
  eq(
    suggestFor(['cake', 'muffin'], ps, {}).map((p) => p.id),
    ['red'],
  )
})

test('/visit FAQ: follows the settings, has the Bahasa Malaysia question, and the JSON-LD matches word for word', () => {
  const faqs = visitFaqs({ opensAt: '6:30 AM', closesAt: '1:00 PM', pickup: DEFAULT_PICKUP })
  ok(faqs.some((f) => f.a.includes('6:30 AM to 1:00 PM')), 'hours')
  ok(faqs.some((f) => f.a.includes('30-minute slots') && f.a.includes('at least an hour')), 'pickup timing')
  const ms = faqs.find((f) => f.lang === 'ms')
  ok(ms && /kedai bahan kek/.test(ms.q + ms.a) && ms.a.includes('6:30 pagi hingga 1:00 petang'), 'Malay question')
  const node = faqNode(faqs) as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] }
  eq(
    node.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]),
    faqs.map((f) => [f.q, f.a]),
  )
  ok(!faqs.some((f) => /grab|lalamove|small-batch|freshly packed/i.test(f.a)), 'claim not to make')
})

test('JSON-LD: store pin, hours in 24h, areas; product offer in MYR with live availability', () => {
  eq(to24h('6:30 AM'), '06:30')
  eq(to24h('1:00 PM'), '13:00')
  eq(to24h('12:00 PM'), '12:00')
  eq(to24h('12:15 AM'), '00:15')
  const s = storeNode({ opensAt: '6:30 AM', closesAt: '1:00 PM' }) as Record<string, any>
  eq(s.geo.latitude, SHOP_GEO.latitude)
  eq([s.openingHoursSpecification[0].opens, s.openingHoursSpecification[0].closes], ['06:30', '13:00'])
  eq(s.address.postalCode, '11900')
  ok(s.areaServed.map((a: { name: string }) => a.name).includes('Relau'), 'areas')
  const p = productNode(product({ id: 'p', name: 'Flour' }), 'https://www.simbakinghouse.com.my/products/flour', 'd') as Record<string, any>
  eq([p.offers['@type'], p.offers.price, p.offers.priceCurrency, p.offers.availability], ['Offer', '9.90', 'MYR', 'https://schema.org/InStock'])
  const out = productNode(product({ id: 'q', name: 'Gone', inStock: false }), 'u', 'd') as Record<string, any>
  eq(out.offers.availability, 'https://schema.org/OutOfStock')
})

test('Ask on WhatsApp: says what it is about, with a link, and leaves room for the question', () => {
  const cake = product({ id: 'c', name: 'Red Velvet Cake Premix', slug: 'red-velvet', weight: '500 g' })
  eq(askProduct(cake), "Hi Sim, I'm looking at Red Velvet Cake Premix (500 g).\nhttps://www.simbakinghouse.com.my/products/red-velvet\n\nMy question: ")
  ok(askProduct(product({ id: 'i', name: 'Icing Sugar 500 g', weight: '500 g' })).startsWith("Hi Sim, I'm looking at Icing Sugar 500 g.\n"), 'size twice')
  ok(askProduct(cake, '5 kg').includes('(5 kg)'), 'picked size')
  ok(askSoldOut(cake).endsWith('When will it be back?'), 'sold out')
  ok(askBigger(cake).endsWith('How much I need: '), 'bigger')
  eq(askOrder('SBH-0042', 'Sun, 20 Dec 2026 · 7:00 AM'), 'Hi Sim, about my order SBH-0042.\nPickup: Sun, 20 Dec 2026 · 7:00 AM\n\nMy question: ')
  eq(waLink('60123456789', 'a & b\n'), 'https://wa.me/60123456789?text=a%20%26%20b%0A')
})

done()
