import { slugify } from './slug'
import { categoryInfo } from './categories'

/** /products/<slug>. Products from the server always carry their slug;
 *  the name is only a fallback for a product saved in an old cart. */
export function productPath(p: { slug?: string; name: string }): string {
  return `/products/${p.slug || slugify(p.name)}`
}

export function categoryPath(categoryName: string): string {
  return `/category/${categoryInfo(categoryName).slug}`
}
