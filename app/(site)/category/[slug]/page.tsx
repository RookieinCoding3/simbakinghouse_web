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
        <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-stone">{cat.intro}</p>

        <nav className="mt-6 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar" aria-label="Aisles">
          <ul className="flex gap-6 w-max border-b border-hairline">
            <li>
              <Link href="/products" prefetch={false} className="relative flex h-11 items-center text-[15px] text-stone hover:text-espresso">
                All
              </Link>
            </li>
            {all.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/category/${c.slug}`}
                  prefetch={false}
                  aria-current={c.slug === cat.slug ? 'page' : undefined}
                  className={cn('relative flex h-11 items-center whitespace-nowrap text-[15px]', c.slug === cat.slug ? 'text-espresso' : 'text-stone hover:text-espresso')}
                >
                  {c.label}
                  {c.slug === cat.slug && <span className="absolute inset-x-0 -bottom-px h-[1.5px] rounded-full bg-espresso" aria-hidden="true" />}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <p className="mt-6 text-[13px] text-stone tabular-nums">
          {items.length} product{items.length === 1 ? '' : 's'}
        </p>
        <div className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-5" data-testid="product-grid">
          {items.map((p, i) => (
            <ProductCard key={p.id} product={lean(p)} priority={i < 2} />
          ))}
        </div>
      </div>
    </main>
  )
}
