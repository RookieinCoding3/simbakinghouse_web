import Link from 'next/link'
import type { Product } from '@/types/product'
import ProductCard from '@/components/products/ProductCard'
import Rail from '@/components/storefront/Rail'

/** A heading, a way to the whole aisle, and a row of its products. */
export default function ProductRail({ title, intro, href, linkLabel, products }: { title: string; intro?: string; href?: string; linkLabel?: string; products: Product[] }) {
  return (
    <div data-testid="product-grid">
      <div className="flex items-end justify-between gap-6">
        <div>
          <h2 className="font-heading text-espresso text-display-md">{title}</h2>
          {intro && <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-stone">{intro}</p>}
        </div>
        {href && (
          <Link href={href} prefetch={false} className="hidden sm:inline-flex shrink-0 min-h-[44px] items-center text-[15px] text-espresso underline decoration-espresso/30 underline-offset-4 hover:decoration-espresso">
            {linkLabel}
          </Link>
        )}
      </div>
      <div className="mt-5">
        <Rail label={title}>
          {products.map((p) => (
            <li key={p.id} className="snap-start shrink-0 w-[42vw] max-w-[200px] sm:w-[200px]">
              <ProductCard product={p} />
            </li>
          ))}
        </Rail>
      </div>
      {href && (
        <Link href={href} prefetch={false} className="sm:hidden mt-5 flex min-h-[48px] items-center justify-center rounded-md border border-espresso/25 text-[15px] text-espresso">
          {linkLabel}
        </Link>
      )}
    </div>
  )
}
