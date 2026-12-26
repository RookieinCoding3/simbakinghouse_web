import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import JsonLd from '@/components/seo/JsonLd'
import ProductCard from '@/components/products/ProductCard'
import { getProducts } from '@/lib/server/catalog'
import { pageMetadata } from '@/lib/seo'
import { categoryBySlug, populatedCategories } from '@/lib/storefront/categories'
import { productPath } from '@/lib/storefront/paths'
import { lean, forDisplay } from '@/lib/storefront/picks'
import { cn } from '@/lib/utils/cn'
import { AISLE, AISLE_ON, AISLE_OFF } from '@/components/products/aisleStyle'
import { graph, breadcrumbNode, itemListNode } from '@/lib/structuredData'

export const revalidate = 300

type Params = { params: Promise<{ slug: string }> }

// Only categories with products have a page (an empty one would be thin
// content); a new category's page appears once it has a product.
export async function generateStaticParams() {
  const products = await getProducts().catch(() => [])
  return populatedCategories(products).map((c) => ({ slug: c.slug }))
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const cat = categoryBySlug(await getProducts(), slug)
  if (!cat) return { title: 'Not found | Sim Baking House', robots: { index: false } }
  return pageMetadata({ path: `/category/${cat.slug}`, title: cat.title, description: cat.description })
}

export default async function CategoryPage({ params }: Params) {
  const { slug } = await params
  const products = await getProducts()
  const cat = categoryBySlug(products, slug)
  if (!cat) notFound()
  const items = forDisplay(products.filter((p) => p.category === cat.name))
  const all = populatedCategories(products)

  return (
    <main className="px-4 sm:px-6 pt-10 pb-20 sm:pt-16">
      <JsonLd
        data={graph(
          breadcrumbNode([
            { name: 'Home', path: '/' },
            { name: cat.label, path: `/category/${cat.slug}` },
          ]),
          itemListNode(cat.heading, items.map((p) => ({ name: p.name, path: productPath(p) }))),
        )}
      />
      <div className="max-w-shop mx-auto">
        <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl">{cat.heading}</h1>

        <div className="lg:mt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
          <nav className="mt-3 lg:mt-0 lg:sticky lg:top-20 lg:self-start" aria-label="Aisles">
            <ul className="flex flex-wrap gap-x-5 lg:flex-col lg:gap-x-0">
              <li className="lg:flex lg:flex-col">
                <Link href="/products" prefetch={false} className={cn(AISLE, AISLE_OFF)}>
                  All
                </Link>
              </li>
              {all.map((c) => (
                <li key={c.slug} className="lg:flex lg:flex-col">
                  <Link href={`/category/${c.slug}`} prefetch={false} aria-current={c.slug === cat.slug ? 'page' : undefined} className={cn(AISLE, c.slug === cat.slug ? AISLE_ON : AISLE_OFF)}>
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-6 lg:mt-0">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6" data-testid="product-grid">
              {items.map((p, i) => (
                <ProductCard key={p.id} product={lean(p)} priority={i < 2} />
              ))}
            </div>
            <p className="mt-16 max-w-[60ch] text-[14px] leading-relaxed text-stone">{cat.intro}</p>
          </div>
        </div>
      </div>
    </main>
  )
}
