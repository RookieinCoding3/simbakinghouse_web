import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import JsonLd from '@/components/seo/JsonLd'
import ProductCard from '@/components/products/ProductCard'
import ProductPurchase from '@/components/products/ProductPurchase'
import { getProducts } from '@/lib/server/catalog'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { pageMetadata } from '@/lib/seo'
import { categoryInfo } from '@/lib/storefront/categories'
import { productPath, categoryPath } from '@/lib/storefront/paths'
import { bakeOf } from '@/lib/storefront/bakes'
import ProductRow from '@/components/products/ProductRow'
import { productTitle, productDescription } from '@/lib/storefront/productSeo'
import { chosenFor } from '@/lib/storefront/goesWith'
import { hasPhoto, lean } from '@/lib/storefront/picks'
import { compareForShop, productAvailability, packLabel } from '@/lib/productView'
import { absoluteUrl } from '@/lib/site'
import { graph, productNode, breadcrumbNode } from '@/lib/structuredData'
import type { Product } from '@/types/product'

export const revalidate = 300

type Params = { params: Promise<{ slug: string }> }

/** The product at this address, or where an older address now points. */
async function resolve(slug: string): Promise<{ product?: Product; moved?: string }> {
  const products = await getProducts()
  const product = products.find((p) => p.slug === slug)
  if (product) return { product }
  const renamed = products.find((p) => p.previousSlugs?.includes(slug))
  return renamed ? { moved: productPath(renamed) } : {}
}

export async function generateStaticParams() {
  const products = await getProducts().catch(() => [])
  return products.map((p) => ({ slug: p.slug! }))
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const { product } = await resolve(slug)
  if (!product) return { title: 'Product not found | Sim Baking House', robots: { index: false } }
  return pageMetadata({
    path: productPath(product),
    title: productTitle(product),
    description: productDescription(product),
    ...(hasPhoto(product) && { image: { url: product.imageUrl, alt: product.name } }),
  })
}

export default async function ProductPage({ params }: Params) {
  const { slug } = await params
  const { product, moved } = await resolve(slug)
  if (moved) permanentRedirect(moved)
  if (!product) notFound()

  const [products, settings] = await Promise.all([getProducts(), fetchShopSettings()])
  const cat = categoryInfo(product.category)
  const url = absoluteUrl(productPath(product))
  const related = products
    .filter((p) => p.category === product.category && p.id !== product.id && productAvailability(p).sellable)
    .sort(compareForShop)
    .slice(0, 4)
  const label = packLabel(product)
  const pack = label === '1 pc' ? '' : label // says nothing
  const chosen = chosenFor(product, products)
  const goesWith = chosen.length ? chosen : (bakeOf(products, product)?.pantry ?? [])

  return (
    <main className="px-4 sm:px-6 pt-4 pb-20">
      <JsonLd
        data={graph(
          productNode(product, url, productDescription(product)),
          breadcrumbNode([
            { name: 'Home', path: '/' },
            { name: cat.label, path: categoryPath(product.category) },
            { name: product.name, path: productPath(product) },
          ]),
        )}
      />
      <article className="max-w-shop mx-auto">
        <nav aria-label="Breadcrumb" className="text-[13px] text-stone">
          <ol className="flex flex-wrap gap-1.5">
            <li>
              <Link href={categoryPath(product.category)} prefetch={false} className="hover:text-espresso">
                {cat.label}
              </Link>
            </li>
          </ol>
        </nav>

        <div className="mt-4 grid gap-8 md:grid-cols-2 md:gap-12 lg:grid-cols-[7fr_5fr] lg:gap-16 md:items-start">
          <div className="relative aspect-[4/5] lg:aspect-square overflow-hidden rounded-md bg-studio">
            <Image src={product.imageUrl} alt={product.name} fill priority sizes="(max-width: 768px) 92vw, (max-width: 1024px) 46vw, 710px" className="object-cover mix-blend-multiply" />
          </div>

          <div className="md:sticky md:top-20 md:pt-2">
            <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl">{product.name}</h1>
            {pack && <p className="mt-2 text-[15px] text-stone">{pack}</p>}
            {product.tagline && <p className="mt-4 text-[17px] leading-relaxed text-espresso">{product.tagline}</p>}

            <div className="mt-8">
              <ProductPurchase product={product} />
            </div>

            {product.alsoNeed?.trim() && (
              <div className="mt-8 text-[15px] leading-relaxed text-stone" data-testid="also-need">
                <h2 className="text-[13px] text-espresso">You will also need</h2>
                <p className="mt-1">{product.alsoNeed}</p>
              </div>
            )}

            <div className="mt-8 divide-y divide-hairline border-y border-hairline" data-testid="product-more">
              {(product.description || product.mentorNote) && (
                <More title="Details">
                  {product.description && <p className="whitespace-pre-line">{product.description}</p>}
                  {product.mentorNote && <p>Sim&apos;s tip: {product.mentorNote}</p>}
                </More>
              )}
              <More title="Pickup">
                <p>
                  Sungai Ara, daily {settings.shopOpensAt} to {settings.shopClosesAt}.{' '}
                  <Link href="/visit" prefetch={false} className="text-espresso underline decoration-espresso/25 underline-offset-4">
                    Find the shop
                  </Link>
                </p>
              </More>
            </div>
          </div>
        </div>
      </article>

      {goesWith.length > 0 && (
        <section className="max-w-shop mx-auto mt-16" data-testid="goes-with">
          <ProductRow title="Goes well with" products={goesWith.map(lean)} />
        </section>
      )}

      {goesWith.length === 0 && related.length > 0 && (
        <section className="max-w-shop mx-auto mt-20" aria-labelledby="related-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="related-title" className="font-heading text-espresso text-display-sm sm:text-display-md">
              More {cat.label.toLowerCase()}
            </h2>
            <Link href={categoryPath(product.category)} prefetch={false} className="shrink-0 text-[14px] text-espresso underline decoration-espresso/25 underline-offset-4">
              See all
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-5">
            {related.map((p) => (
              <ProductCard key={p.id} product={lean(p)} />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}

/** A closed line that opens on tap, so the page stays short. */
function More({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between text-[15px] text-espresso [&::-webkit-details-marker]:hidden">
        {title}
        <svg className="w-4 h-4 shrink-0 text-stone transition-transform group-open:rotate-45" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M8 3v10M3 8h10" />
        </svg>
      </summary>
      <div className="space-y-4 pb-5 text-[15px] leading-relaxed text-stone">{children}</div>
    </details>
  )
}
