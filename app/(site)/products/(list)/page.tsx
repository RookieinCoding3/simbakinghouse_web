import ProductsPageClient from '@/components/products/ProductsPageClient'
import JsonLd from '@/components/seo/JsonLd'
import { getProducts } from '@/lib/server/catalog'
import { pageMetadata, PAGE_SEO } from '@/lib/seo'
import { productPath } from '@/lib/storefront/paths'
import { graph, breadcrumbNode, itemListNode } from '@/lib/structuredData'

export const metadata = pageMetadata({ path: '/products', ...PAGE_SEO.products })

// Stock and price edits show within 5 minutes.
export const revalidate = 300

export default async function ProductsPage() {
  // Not caught: a failed first read shows error.tsx, while a failed
  // background refresh keeps the last good page. An empty shop is not an
  // error and must not look like one.
  const products = await getProducts()
  return (
    <>
      <JsonLd
        data={graph(
          breadcrumbNode([
            { name: 'Home', path: '/' },
            { name: 'All products', path: '/products' },
          ]),
          itemListNode('Baking supplies', products.map((p) => ({ name: p.name, path: productPath(p) }))),
        )}
      />
      <ProductsPageClient initialProducts={products} />
    </>
  )
}
