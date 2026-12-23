import Image from 'next/image'
import Link from 'next/link'
import type { Product } from '@/types/product'
import { priceFrom, packLabel } from '@/lib/productView'
import { formatSen } from '@/lib/money'
import { productPath } from '@/lib/storefront/paths'
import { oneLine } from '@/lib/storefront/picks'
import AddToCart from '@/components/products/AddToCart'

/** Two or three products, one per screen on a phone: a large photo on the
 *  studio surface, one line about it, the price, and + Add. */
export default function SignaturePicks({ products }: { products: Product[] }) {
  if (products.length === 0) return null
  return (
    <section id="signature-picks" className="scroll-mt-20 px-4 sm:px-6 pb-16" aria-labelledby="signature-title" data-testid="best-sellers">
      <div className="max-w-shop mx-auto">
        <h2 id="signature-title" className="font-heading text-espresso text-display-md sm:text-display-lg mb-6 sm:mb-8">
          Signature picks
        </h2>
        <div className="grid gap-4 sm:gap-6 md:grid-cols-3">
          {products.map((p, i) => {
            const price = priceFrom(p)
            const pack = packLabel(p)
            return (
              <article key={p.id} className="rounded-3xl bg-studio p-5 sm:p-6 flex flex-col" data-testid="product-card" data-product-id={p.id}>
                <Link href={productPath(p)} prefetch={false} className="block relative aspect-[4/5] md:aspect-square overflow-hidden rounded-2xl bg-canvas" tabIndex={-1} aria-hidden="true">
                  {/* The first pick is the page's first photo (the hero is type only),
                      partly in the first screen on a phone: load it first. */}
                  <Image src={p.imageUrl} alt="" fill priority={i === 0} sizes="(max-width: 768px) 92vw, 360px" className="object-cover" />
                </Link>
                <div className="pt-5 flex-1 flex flex-col">
                  <h3 className="font-heading text-espresso text-display-sm">
                    <Link href={productPath(p)} prefetch={false} className="outline-none focus-visible:underline">
                      {p.name}
                    </Link>
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-stone">{oneLine(p)}</p>
                  <div className="mt-auto pt-5 flex items-center justify-between gap-4">
                    <p className="text-espresso tabular-nums">
                      {price && (
                        <span className="text-[17px]">
                          {price.from && <span className="text-stone text-sm">From </span>}
                          {formatSen(price.priceSen)}
                        </span>
                      )}
                      {pack && <span className="block text-[13px] text-stone">{pack}</span>}
                    </p>
                    <AddToCart product={p} variant="pill" />
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
