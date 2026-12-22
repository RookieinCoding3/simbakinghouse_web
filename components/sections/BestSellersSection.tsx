'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Product } from '@/types/product'
import ProductCard from '@/components/products/ProductCard'
import ProductModal from '@/components/products/ProductModal'

/** Best sellers with add / − + on each card, so ordering starts on the home page. */
export default function BestSellersSection({ products, title }: { products: Product[]; title: string }) {
  const [open, setOpen] = useState<Product | null>(null)
  if (products.length === 0) return null
  return (
    <section id="best-sellers" className="max-w-[1400px] mx-auto px-5 lg:px-12 py-8 md:py-12 scroll-mt-20" data-testid="best-sellers">
      <div className="flex items-end justify-between gap-3 mb-4">
        <h2 className="font-heading text-2xl sm:text-3xl text-ink">{title}</h2>
        <Link href="/products" className="text-xs uppercase tracking-widest text-ink font-semibold underline underline-offset-4 whitespace-nowrap">
          Shop all &rarr;
        </Link>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-6 md:gap-x-6">
        {products.map((p, i) => (
          <ProductCard key={p.id} product={p} onOpen={() => setOpen(p)} priority={i < 2} />
        ))}
      </div>
      <ProductModal product={open} isOpen={open !== null} onClose={() => setOpen(null)} />
    </section>
  )
}
