'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import type { Product } from '@/types/product'
import type { CategoryInfo } from '@/lib/storefront/categories'
import { cn } from '@/lib/utils/cn'
import ProductCard from '@/components/products/ProductCard'

const SHOWN = 12
const OFFER = '__offer'

/** The whole shop in one place: a row of aisles over a plain grid. An aisle
 *  shows its first twelve and links to its own page for the rest. */
export default function ShopGrid({ products, categories, offerIds }: { products: Product[]; categories: CategoryInfo[]; offerIds: string[] }) {
  const [active, setActive] = useState<string | null>(null)
  const current = categories.find((c) => c.name === active) ?? null
  const list = useMemo(() => {
    if (active === OFFER) return products.filter((p) => offerIds.includes(p.id))
    return current ? products.filter((p) => p.category === current.name) : products
  }, [products, current, active, offerIds])
  const tabs = [
    { name: null as string | null, label: 'All' },
    ...(offerIds.length ? [{ name: OFFER, label: 'On offer' }] : []),
    ...categories.map((c) => ({ name: c.name as string | null, label: c.label })),
  ]

  return (
    <section className="px-4 sm:px-6 pt-12 sm:pt-20 pb-16 sm:pb-24" aria-labelledby="shop-title">
      <div className="max-w-shop mx-auto">
        <h2 id="shop-title" className="font-heading text-espresso text-display-md">
          Shop
        </h2>
        <div className="mt-2 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar" role="tablist" aria-label="Aisles">
          <div className="flex gap-6 w-max">
            {tabs.map((t) => (
              <button
                key={t.name ?? 'all'}
                type="button"
                role="tab"
                aria-selected={active === t.name}
                onClick={() => setActive(t.name)}
                className={cn('relative h-11 text-[15px] whitespace-nowrap transition-colors', active === t.name ? 'text-espresso' : 'text-stone hover:text-espresso')}
                data-testid="category-tab"
              >
                {t.label}
                <span className={cn('absolute inset-x-0 bottom-1 h-px', active === t.name ? 'bg-espresso' : 'bg-transparent')} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-9 sm:gap-x-6 sm:gap-y-12" data-testid="product-grid">
          {list.slice(0, SHOWN).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>

        {(active !== OFFER || list.length > SHOWN) && (
          <p className="mt-12 text-center">
            <Link
              href={current ? `/category/${current.slug}` : '/products'}
              prefetch={false}
              className="inline-flex h-12 items-center rounded-md border border-espresso/25 px-7 text-[15px] text-espresso hover:border-espresso transition-colors"
              data-testid="hero-order-now"
            >
              {current ? `See all ${list.length} in ${current.label.toLowerCase()}` : `See all ${products.length} products`}
            </Link>
          </p>
        )}
      </div>
    </section>
  )
}
