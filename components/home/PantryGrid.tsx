'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import type { Product } from '@/types/product'
import type { CategoryInfo } from '@/lib/storefront/categories'
import { cn } from '@/lib/utils/cn'
import ProductCard from '@/components/products/ProductCard'

const SHOWN = 8

/** One row of aisles over a 2-column grid; each aisle shows its first
 *  eight and links to its own page for the rest. */
export default function PantryGrid({ products, categories }: { products: Product[]; categories: CategoryInfo[] }) {
  const [active, setActive] = useState<string | null>(null)
  const current = categories.find((c) => c.name === active) ?? null
  const list = useMemo(() => (current ? products.filter((p) => p.category === current.name) : products), [products, current])

  return (
    <section className="px-4 sm:px-6 pb-20" aria-labelledby="pantry-title">
      <div className="max-w-shop mx-auto">
        <h2 id="pantry-title" className="font-heading text-espresso text-display-md sm:text-display-lg">
          The pantry
        </h2>
        <div className="mt-4 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar" role="tablist" aria-label="Aisles">
          <div className="flex gap-6 w-max border-b border-hairline">
            {[{ name: null as string | null, label: 'All' }, ...categories.map((c) => ({ name: c.name as string | null, label: c.label }))].map((t) => (
              <button
                key={t.name ?? 'all'}
                type="button"
                role="tab"
                aria-selected={active === t.name}
                onClick={() => setActive(t.name)}
                className={cn(
                  'relative h-11 text-[15px] whitespace-nowrap transition-colors',
                  active === t.name ? 'text-espresso' : 'text-stone hover:text-espresso',
                )}
                data-testid="category-tab"
              >
                {t.label}
                <span className={cn('absolute inset-x-0 -bottom-px h-[1.5px] rounded-full transition-colors', active === t.name ? 'bg-espresso' : 'bg-transparent')} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-5" data-testid="product-grid">
          {list.slice(0, SHOWN).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>

        <p className="mt-10 text-center">
          <Link
            href={current ? `/category/${current.slug}` : '/products'}
            prefetch={false}
            className="inline-flex h-11 items-center rounded-full border border-espresso/20 px-6 text-[15px] text-espresso hover:border-espresso transition-colors"
          >
            {current ? `See all ${list.length} in ${current.label.toLowerCase()}` : `See all ${products.length} products`}
          </Link>
        </p>
      </div>
    </section>
  )
}
