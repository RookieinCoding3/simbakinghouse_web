import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import JsonLd from '@/components/seo/JsonLd'
import ProductCard from '@/components/products/ProductCard'
import ProductRail from '@/components/home/ProductRail'
import { getProducts } from '@/lib/server/catalog'
import { pageMetadata } from '@/lib/seo'
import { bakesFor } from '@/lib/storefront/bakes'
import { lean } from '@/lib/storefront/picks'
import { productPath } from '@/lib/storefront/paths'
import { graph, breadcrumbNode, itemListNode } from '@/lib/structuredData'

export const revalidate = 300

type Params = { params: Promise<{ slug: string }> }

export async function generateStaticParams() {
  return bakesFor(await getProducts().catch(() => [])).map((b) => ({ slug: b.slug }))
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const bake = bakesFor(await getProducts()).find((b) => b.slug === slug)
  if (!bake) return { title: 'Not found | Sim Baking House', robots: { index: false } }
  return pageMetadata({ path: `/bake/${slug}`, title: bake.title, description: bake.description })
}

export default async function BakePage({ params }: Params) {
  const { slug } = await params
  const bakes = bakesFor(await getProducts())
  const bake = bakes.find((b) => b.slug === slug)
  if (!bake) notFound()
  return (
    <main>
      <JsonLd
        data={graph(
          breadcrumbNode([
            { name: 'Home', path: '/' },
            { name: bake.label, path: `/bake/${bake.slug}` },
          ]),
          itemListNode(bake.label, bake.main.map((p) => ({ name: p.name, path: productPath(p) }))),
        )}
      />
      <section className="px-4 sm:px-6 pt-8 sm:pt-12">
        <div className="max-w-shop mx-auto md:grid md:grid-cols-2 md:gap-14 md:items-center">
          <div className="relative aspect-[2/1] md:aspect-[5/4] md:order-2 overflow-hidden rounded-md bg-studio">
            <Image src={bake.cover} alt="" fill priority sizes="(max-width: 768px) 100vw, 576px" className="object-cover" />
          </div>
          <div className="pt-7 md:pt-0">
            <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl">{bake.label}</h1>
            <p className="mt-3 max-w-[40ch] text-[17px] leading-relaxed text-stone">{bake.intro}</p>
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 py-10 sm:py-14">
        <div className="max-w-shop mx-auto">
          <h2 className="font-heading text-espresso text-display-md">Start with one of these</h2>
          <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-8 sm:gap-x-5" data-testid="bake-products">
            {bake.main.map((p, i) => (
              <ProductCard key={p.id} product={lean(p)} priority={i < 2} />
            ))}
          </div>
        </div>
      </section>

      {bake.pantry.length > 0 && (
        <section className="px-4 sm:px-6 pb-12 sm:pb-16">
          <div className="max-w-shop mx-auto">
            <ProductRail title="Goes well with" products={bake.pantry.map(lean)} />
          </div>
        </section>
      )}

      <nav aria-label="Other bakes" className="px-4 sm:px-6 py-12 sm:py-16">
        <div className="max-w-shop mx-auto">
          <h2 className="font-heading text-espresso text-display-md">Or bake something else</h2>
          <ul className="mt-4 grid sm:grid-cols-2 sm:gap-x-10">
            {bakes
              .filter((b) => b.slug !== bake.slug)
              .map((b) => (
                <li key={b.slug} className="border-b border-hairline">
                  <Link href={`/bake/${b.slug}`} prefetch={false} className="flex items-center gap-4 py-3 text-[17px] text-espresso hover:text-caramel transition-colors">
                    <span className="relative w-14 h-14 shrink-0 overflow-hidden rounded-md bg-studio">
                      <Image src={b.cover} alt="" fill sizes="56px" className="object-cover" />
                    </span>
                    {b.label}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      </nav>
    </main>
  )
}
