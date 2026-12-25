'use client'

import Image from 'next/image'
import Link from 'next/link'
import type { BakeSet } from '@/lib/storefront/bakes'
import { useCart } from '@/lib/cart/CartContext'
import { onlineUnits } from '@/lib/productView'
import { productPath } from '@/lib/storefront/paths'
import { formatSen } from '@/lib/money'

/** Three things that belong together, in the bag with one tap. */
export default function BakeSets({ sets }: { sets: BakeSet[] }) {
  const { addItem } = useCart()
  if (sets.length === 0) return null
  return (
    <section className="bg-butter px-4 sm:px-6 py-14 sm:py-20" aria-labelledby="sets-title" data-testid="bake-sets">
      <div className="max-w-shop mx-auto">
        <h2 id="sets-title" className="font-heading text-espresso text-display-md">
          Easy sets
        </h2>
        <p className="mt-2 text-[15px] text-espresso/80">Three things that go together. Check the pack for eggs, oil or anything else you need.</p>
        <div className="mt-8 grid gap-12 md:grid-cols-3 md:gap-8">
          {sets.map((s) => (
            <article key={s.id} className="flex flex-col" data-testid="bake-set">
              <div className="grid grid-cols-3 grid-rows-2 gap-1.5 aspect-[4/3]">
                {s.items.map((p, i) => (
                  <Link key={p.id} href={productPath(p)} prefetch={false} aria-label={p.name} className={`relative overflow-hidden rounded-md bg-canvas ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
                    <Image src={p.imageUrl} alt="" fill sizes={i === 0 ? '(max-width: 768px) 62vw, 240px' : '(max-width: 768px) 31vw, 120px'} className="object-cover" />
                  </Link>
                ))}
              </div>
              <h3 className="mt-4 font-heading text-espresso text-display-sm">{s.title}</h3>
              <p className="mt-1 text-[15px] text-espresso/80">{s.line}</p>
              <ul className="mt-4 mb-5 text-[15px] text-espresso">
                {s.items.map((p) => (
                  <li key={p.id} className="flex justify-between gap-4 py-1">
                    <span>{p.name}</span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums">{formatSen(onlineUnits(p)[0].priceSen)}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => s.items.forEach((p, i) => addItem(p, 1, undefined, { openDrawer: i === s.items.length - 1 }))}
                className="mt-auto h-12 rounded-md bg-espresso text-canvas text-[15px] font-medium tabular-nums hover:bg-caramel transition-colors"
                data-testid="add-set"
              >
                Add all {s.items.length}, {formatSen(s.totalSen)}
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
