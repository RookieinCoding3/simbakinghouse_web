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
import ProductRail from '@/components/home/ProductRail'
import { productTitle, productDescription } from '@/lib/storefront/productSeo'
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
  const pack = packLabel(product)
  const goesWith = bakeOf(products, product)?.pantry ?? []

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
              <Link href="/" prefetch={false} className="hover:text-espresso">
                Home
              </Link>
              <span aria-hidden="true"> /</span>
            </li>
            <li>
              <Link href={categoryPath(product.category)} prefetch={false} className="hover:text-espresso">
                {cat.label}
              </Link>
            </li>
          </ol>
        </nav>

        <div className="mt-4 grid gap-8 md:grid-cols-2 md:gap-12">
          <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-studio">
            <Image src={product.imageUrl} alt={product.name} fill priority sizes="(max-width: 768px) 92vw, 560px" className="object-cover mix-blend-multiply" />
          </div>

          <div className="md:pt-6">
            <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl">{product.name}</h1>
            {pack && <p className="mt-2 text-[15px] text-stone">{pack}</p>}
            {product.tagline && <p className="mt-4 text-[17px] leading-relaxed text-espresso">{product.tagline}</p>}

            <div className="mt-8">
              <ProductPurchase product={product} />
            </div>

            <div className="mt-10 space-y-6 border-t border-hairline pt-8 text-[15px] leading-relaxed text-stone">
              {product.description && <p className="whitespace-pre-line">{product.description}</p>}
              {product.alsoNeed?.trim() && (
                <div data-testid="also-need">
                  <h2 className="text-[13px] text-espresso">You will also need</h2>
                  <p className="mt-1">{product.alsoNeed}</p>
                </div>
              )}
              {product.mentorNote && (
                <div>
                  <h2 className="text-[13px] text-espresso">Sim&apos;s tip</h2>
                  <p className="mt-1">{product.mentorNote}</p>
                </div>
              )}
              <div>
                <h2 className="text-[13px] text-espresso">Pickup</h2>
                <p className="mt-1">
                  Collect at our shop in Sungai Ara, Bayan Lepas, at a time you choose. Open daily, {settings.shopOpensAt} to {settings.shopClosesAt}.{' '}
                  <Link href="/visit" prefetch={false} className="text-espresso underline decoration-espresso/25 underline-offset-4">
                    Visit &amp; pickup info
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </article>

      {goesWith.length > 0 && (
        <section className="max-w-shop mx-auto mt-16" data-testid="goes-with">
          <ProductRail title="Goes well with" products={goesWith.map(lean)} />
        </section>
      )}

      {related.length > 0 && (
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
