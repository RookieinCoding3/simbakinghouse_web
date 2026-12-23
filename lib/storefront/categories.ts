// Category pages: /category/<slug>. A category gets a page (and a tab, and
// a sitemap entry) only while it has products on sale, so an empty one is
// never indexed; it appears by itself once Sim adds a product to it.
// Copy is about what the shop actually stocks; keep it that way.
import { slugify } from './slug'

export interface CategoryInfo {
  /** The category name as saved on products (Firestore `category`). */
  name: string
  slug: string
  /** Short label for the tab row. */
  label: string
  /** The page's one <h1>. */
  heading: string
  /** Two short lines under the heading. */
  intro: string
  /** <title>, 60 characters at most. */
  title: string
  /** Meta description, 145–155 characters. */
  description: string
}

const KNOWN: CategoryInfo[] = [
  {
    name: 'Premix',
    slug: 'premix',
    label: 'Premixes',
    heading: 'Premixes',
    intro: 'Butter cake, chiffon, red velvet, brownies, muffins and cookies, plus huat kuih, cai kuih and yam kuih premixes.',
    title: 'Cake & Kuih Premix in Bayan Lepas, Penang | Sim Baking House',
    description:
      'Cake, cookie and kuih premixes in Bayan Lepas, Penang: butter cake, chiffon, red velvet, huat kuih and more. Order online, collect at a time you choose.',
  },
  {
    name: 'Dairy Products',
    slug: 'butter-cream',
    label: 'Butter & cream',
    heading: 'Butter & cream',
    intro: 'Anchor, Lescure, Flechard, Golden Churn and SCS butter, salted and unsalted, with Anchor and Emborg whipping cream.',
    title: 'Butter & Whipping Cream in Penang | Sim Baking House',
    description:
      'Anchor, Lescure, Golden Churn and SCS butter with Anchor and Emborg whipping cream, in Bayan Lepas, Penang. Order online and collect at a time you choose.',
  },
  {
    name: 'Flours and Grains',
    slug: 'flour',
    label: 'Flour',
    heading: 'Flour',
    intro: 'Bread, cake, plain, self-raising, pau and whole wheat flour, including Japanese and Taiwanese bread and cake flours.',
    title: 'Bread & Cake Flour in Penang | Sim Baking House',
    description:
      'Bread, cake, plain, pau and whole wheat flour, including Japanese and Taiwanese flours, in Bayan Lepas, Penang. Order online, collect at a time you choose.',
  },
  {
    name: 'Sugar & Sweeteners',
    slug: 'sugar',
    label: 'Sugar',
    heading: 'Sugar',
    intro: 'Castor, icing and brown sugar in 500 g and 1 kg packs, for sponges, buttercream and everything in between.',
    title: 'Castor, Icing & Brown Sugar, Penang | Sim Baking House',
    description:
      'Castor, icing and brown sugar in 500 g and 1 kg packs, from Sim Baking House in Bayan Lepas, Penang. Order online, pay by DuitNow QR, collect at the shop.',
  },
  {
    name: 'Food Additives',
    slug: 'yeast-colouring-flavours',
    label: 'Yeast, colours & flavours',
    heading: 'Yeast, colours & flavours',
    intro: 'Active dry yeast, double-action baking powder, food colouring, and vanilla, rum and coffee flavours for cakes and kuih.',
    title: 'Yeast, Food Colouring & Flavours, Penang | Sim Baking House',
    description:
      'Active dry yeast, baking powder, food colouring and vanilla, rum and coffee flavours in Bayan Lepas, Penang. Order online and collect at a time you choose.',
  },
  {
    name: 'Chocolate & Cocoa',
    slug: 'chocolate-cocoa',
    label: 'Chocolate & cocoa',
    heading: 'Chocolate & cocoa',
    intro: 'Cocoa powder and baking chocolate, ready to collect from the shop in Sungai Ara.',
    title: 'Cocoa & Baking Chocolate in Penang | Sim Baking House',
    description:
      'Cocoa powder and baking chocolate from Sim Baking House in Bayan Lepas, Penang. Order online, pay by DuitNow QR and collect at a time you choose in store.',
  },
  {
    name: 'Baking Tools & Accessories',
    slug: 'baking-tools',
    label: 'Tools',
    heading: 'Baking tools',
    intro: 'Tins, tools and accessories for baking at home, ready to collect from the shop in Sungai Ara.',
    title: 'Baking Tools in Sungai Ara, Penang | Sim Baking House',
    description:
      'Baking tins, tools and accessories from Sim Baking House in Sungai Ara, Bayan Lepas, Penang. Order online, pay by DuitNow QR, collect when it suits you.',
  },
]

/** Tab order: the shop's core aisles first. */
export const CATEGORY_ORDER = KNOWN.map((c) => c.name)

/** Any category, including ones added later in the admin. */
export function categoryInfo(name: string): CategoryInfo {
  const known = KNOWN.find((c) => c.name === name)
  if (known) return known
  const label = name
  return {
    name,
    slug: slugify(name) || 'other',
    label,
    heading: label,
    intro: `${label} from Sim Baking House in Sungai Ara, Bayan Lepas. Order online and collect at a time you choose.`,
    title: `${label} in Penang | Sim Baking House`.slice(0, 60),
    description: `${label} from Sim Baking House in Sungai Ara, Bayan Lepas, Penang. Order online, pay by DuitNow QR and collect at the shop at a time you choose.`,
  }
}

/** Categories that have products, in tab order (known ones first). */
export function populatedCategories(products: { category: string }[]): CategoryInfo[] {
  const names = [...new Set(products.map((p) => p.category).filter((c) => c && c !== 'Uncategorized'))]
  const rank = (n: string) => {
    const i = CATEGORY_ORDER.indexOf(n)
    return i === -1 ? CATEGORY_ORDER.length : i
  }
  return names.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map(categoryInfo)
}

export function categoryBySlug(products: { category: string }[], slug: string): CategoryInfo | undefined {
  return populatedCategories(products).find((c) => c.slug === slug)
}
