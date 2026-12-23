// Web addresses for products and categories: /products/<slug>,
// /category/<slug>. Product slugs are saved on the product (slug), so a
// renamed product keeps its address; an address Sim changes by hand is kept
// in previousSlugs and redirects to the new one.

/** "Bread Flour (High Protein)" -> "bread-flour-high-protein". */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isValidSlug(s: unknown): s is string {
  return typeof s === 'string' && s.length > 0 && s.length <= 80 && SLUG_PATTERN.test(s)
}

/** A second product whose name makes the same slug gets a short, stable
 *  suffix from its id. */
export function withIdSuffix(slug: string, id: string): string {
  return `${slug}-${id.slice(0, 6).toLowerCase().replace(/[^a-z0-9]/g, '')}`
}

interface Sluggable {
  id: string
  name: string
  slug?: string
}

/**
 * Every product's address. A saved slug always wins; products without one
 * (not saved since slugs existed) get one from their name, unique among the
 * rest. Ties go to the saved slug, then to the lower id, so the result never
 * depends on list order.
 */
export function assignSlugs(products: Sluggable[]): Map<string, string> {
  const out = new Map<string, string>()
  const taken = new Set<string>()
  for (const p of products) {
    if (isValidSlug(p.slug) && !taken.has(p.slug)) {
      out.set(p.id, p.slug)
      taken.add(p.slug)
    }
  }
  const rest = products.filter((p) => !out.has(p.id)).sort((a, b) => (a.id < b.id ? -1 : 1))
  for (const p of rest) {
    const base = slugify(p.name) || 'product'
    const slug = taken.has(base) ? withIdSuffix(base, p.id) : base
    out.set(p.id, slug)
    taken.add(slug)
  }
  return out
}
