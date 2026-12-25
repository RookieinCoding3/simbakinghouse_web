'use client'

import { memo } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import type { Product } from '@/types/product'
import { cn } from '@/lib/utils/cn'
import { productAvailability, onlineUnits, priceFrom, packLabel } from '@/lib/productView'
import { formatSen } from '@/lib/money'
import { productPath } from '@/lib/storefront/paths'
import { PromoBadge, useProductPromo } from '@/components/storefront/Promotions'
import AddToCart from './AddToCart'

/** Photo on a studio surface (multiplied, so white-background pack shots
 *  and kitchen photos sit on the same soft tile), name, pack size, price; a round + in the
 *  photo's corner. The card links to the product's own page. */
function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { sellable, status } = productAvailability(product)
  const units = onlineUnits(product)
  const price = priceFrom(product)
  const { salePriceSen } = useProductPromo(product.id, units.length === 1 ? units[0].priceSen : null)
  const href = productPath(product)
  const label = packLabel(product)
  const pack = label === '1 pc' ? '' : label // says nothing on a card
  return (
    <article className="group relative flex flex-col" data-testid="product-card" data-product-id={product.id}>
      <div className="relative">
        <Link href={href} prefetch={false} className="block relative aspect-[4/5] overflow-hidden rounded-md bg-studio" tabIndex={-1} aria-hidden="true">
          <Image
            src={product.imageUrl || '/images/placeholder-product.jpg'}
            alt=""
            fill
            priority={priority}
            sizes="(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 270px"
            className={cn('object-cover mix-blend-multiply', !sellable && 'opacity-45 grayscale')}
          />
        </Link>
        <div className="absolute bottom-2 right-2">
          <AddToCart product={product} />
        </div>
      </div>
      <div className="pt-3 space-y-1">
        <PromoBadge productId={product.id} className="inline-block rounded-full !shadow-none" />
        <h3 className="text-[15px] leading-snug text-espresso line-clamp-2">
          <Link href={href} prefetch={false} className="focus-visible:underline outline-none">
            {product.name}
          </Link>
        </h3>
        {pack && <p className="text-[13px] text-stone">{pack}</p>}
        {price && (
          <p className="text-[15px] text-espresso tabular-nums">
            {salePriceSen !== null ? (
              <span data-testid="sale-price">
                <span className="text-caramel font-medium">{formatSen(salePriceSen)}</span>{' '}
                <span className="text-stone/70 line-through text-[13px]">{formatSen(price.priceSen)}</span>
              </span>
            ) : (
              <span data-testid="card-price">
                {price.from && <span className="text-stone text-[13px]">From </span>}
                {formatSen(price.priceSen)}
              </span>
            )}
          </p>
        )}
        <StockLine status={sellable ? status : 'out'} chilled={product.chilled === true} />
      </div>
    </article>
  )
}

/** Quiet text, never a sticker: only what changes a decision. */
function StockLine({ status, chilled }: { status: ReturnType<typeof productAvailability>['status']; chilled: boolean }) {
  const parts: React.ReactNode[] = []
  if (status === 'out') parts.push(<span key="o">Out of stock</span>)
  else if (status === 'low') parts.push(<span key="l">A few left</span>)
  if (chilled) parts.push(<span key="c" data-testid="chilled-tag">Kept chilled</span>)
  if (parts.length === 0) return null
  return <p className="text-[12px] text-stone flex gap-2">{parts}</p>
}

export default memo(ProductCard)
