// The live catalogue's own names (Dec 2026) land in the right bakes.
import { bakesFor, bakeOf } from '../../lib/storefront/bakes'
import { favourites, homePicks } from '../../lib/storefront/picks'
import type { Product } from '../../types/product'
import { test, eq, ok, done } from './harness'

const p = (name: string, category: string, over: Partial<Product> = {}): Product => ({ id: name, name, category, price: 5, inStock: true, featured: false, description: '', imageUrl: 'https://x/p.jpg', ...over })
const premix = ['Belgium (original)', 'Biscuit Mix', 'Butter Cake Premix', 'Cai Kuih', 'Caramel Cake', 'Carrot Cake', 'Chiffon Cake Mix', 'Chocolate Muffin Premix', 'Cookies Mix', 'Cream Puff', 'Easy Huat Kuih', 'Fudge Brownie Cake', 'German Cookies', 'Huat Kuih', 'Jelly Mooncake', 'Mixed Fruit Cake', 'Muffin (Original)', 'Muffin Chocolate Premix', 'Pancake', 'Red Velvet Cake Premix', 'Sugee Cake', 'Vanilla Cake Premix', 'Waffle Mix', 'Waffle Premix', 'Yam Kuih']
const all = [
  ...premix.map((n) => p(n, 'Premix')),
  ...['Bread Flour (High Protein)', 'Pau Flour', 'Rose Flour', 'Japan Cake Flour - Diamond'].map((n) => p(n, 'Flours and Grains')),
  ...['Anchor Unsalted Butter', 'Anchor UHT Whipping Cream 200mL', 'Golden churn (250g)', 'Emborg Whipping Cream 200mL'].map((n) => p(n, 'Dairy Products')),
  p('French Vanilla 25mL', 'Food Additives'),
]

test('every premix is in exactly one bake', () => {
  const bakes = bakesFor(all)
  eq(bakes.map((b) => b.slug), ['cakes', 'kuih', 'cookies', 'waffles-muffins', 'bread-pau'])
  for (const n of premix) eq(bakes.filter((b) => b.main.some((x) => x.name === n)).length, 1, n)
  eq(bakes[1].main.map((x) => x.name).sort(), ['Cai Kuih', 'Easy Huat Kuih', 'Huat Kuih', 'Jelly Mooncake', 'Yam Kuih'])
  eq(bakes[4].main.map((x) => x.name), ['Bread Flour (High Protein)', 'Pau Flour'])
})

test('nothing in stock: the bake is not shown; out-of-stock extras are left out', () => {
  const none = all.map((x) => (/kuih|mooncake/i.test(x.name) ? { ...x, inStock: false } : x))
  ok(!bakesFor(none).some((b) => b.slug === 'kuih'), 'kuih shown')
  const noButter = all.map((x) => (x.name === 'Anchor Unsalted Butter' ? { ...x, inStock: false } : x))
  ok(!bakesFor(noButter)[0].pantry.some((x) => x.name === 'Anchor Unsalted Butter'), 'butter offered')
  eq(bakeOf(all, all.find((x) => x.name === 'Pau Flour')!)?.slug, 'bread-pau')
})

test('favourites are only real ones', () => {
  eq(favourites(all, []), [])
  eq(favourites(all.map((x) => (x.name === 'Pancake' ? { ...x, isBestSeller: true } : x)), ['Yam Kuih', 'gone']).map((x) => x.name), ['Pancake', 'Yam Kuih'])
})

test("the home page's four: offers, then favourites, then a premix from each bake", () => {
  const own = all.map((x) => ({ ...x, imageUrl: `https://x/${x.name}.jpg` }))
  const bakes = bakesFor(own)
  const plain = homePicks(own, { onOffer: [], frequentIds: [], bakes })
  eq(plain.length, 4)
  ok(plain.every((x) => x.category === 'Premix'), 'only premixes when nothing else is known')
  ok(!plain.some((x) => bakes.some((k) => k.cover === x.imageUrl)), 'repeats a photo already on the page')
  const offer = own.find((x) => x.name === 'Waffle Mix')!
  const hidden = { ...own.find((x) => x.name === 'Pancake')!, inStock: false }
  const list = homePicks(own.map((x) => (x.id === hidden.id ? hidden : x)), { onOffer: [hidden, offer], frequentIds: ['Yam Kuih'], bakes })
  eq(list.slice(0, 2).map((x) => x.name), ['Waffle Mix', 'Yam Kuih'])
  eq(new Set(list.map((x) => x.id)).size, 4)
})

test('search copy fits: titles up to 60, descriptions 145–155', () => {
  for (const b of bakesFor(all)) {
    ok(b.title.length <= 60, `${b.slug} title ${b.title.length}`)
    ok(b.description.length >= 145 && b.description.length <= 155, `${b.slug} description ${b.description.length}`)
  }
})

done()
