'use client'

import { memo } from 'react'
import Image from 'next/image'
import type { Product } from '@/types/product'
import { cn } from '@/lib/utils/cn'
import { productAvailability, onlineUnits, priceFrom, isBestSeller } from '@/lib/productView'
import { formatSen } from '@/lib/money'
import { PromoBadge, useProductPromo } from '@/components/storefront/Promotions'
import AddToCart from './AddToCart'

interface ProductCardProps {
  product: Product
  /** Opens the product drawer (details, sizes). */
  onOpen: () => void
  /** Above-the-fold cards load their photo eagerly. */
  priority?: boolean
}

/** Photo, name, size, price, stock, and an add / − + control. */
function ProductCard({ product, onOpen, priority = false }: ProductCardProps) {
  const { sellable, status } = productAvailability(product)
  const units = onlineUnits(product)
  const price = priceFrom(product)
  const { salePriceSen } = useProductPromo(product.id, units.length === 1 ? units[0].priceSen : null)
  const sizeLabel = units.length === 1 ? units[0].label : `${units.length} sizes`
  return (
    <div className="group flex flex-col h-full" data-testid="product-card" data-product-id={product.id}>
      <button type="button" onClick={onOpen} className="text-left flex-1 flex flex-col" aria-label={`${product.name}, details`}>
        <div className="relative aspect-square overflow-hidden bg-white border border-line">
          <Image
            src={product.imageUrl || '/images/placeholder-product.jpg'}
            alt=""
            fill
            priority={priority}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className={cn('object-cover transition-transform duration-500 group-hover:scale-105', !sellable && 'grayscale opacity-40')}
          />
          {isBestSeller(product) && (
            <span className="absolute top-2 left-2 bg-clay text-paper text-[10px] font-semibold uppercase px-2 py-1 tracking-widest" data-testid="bestseller">
              Best seller
            </span>
          )}
          <PromoBadge productId={product.id} className="absolute top-2 right-2" />
        </div>
        <div className="pt-2.5 pb-2 space-y-0.5 flex-1">
          <h3 className="text-sm leading-snug text-ink line-clamp-2 group-hover:text-clay min-h-[2.5em]">{product.name}</h3>
          {sizeLabel && <p className="text-xs text-muted">{sizeLabel}</p>}
          <div className="flex items-baseline justify-between gap-2 pt-0.5">
            {price &&
              (salePriceSen !== null ? (
                <p className="text-base font-semibold whitespace-nowrap" data-testid="sale-price">
                  <span className="text-[#B42318]">{formatSen(salePriceSen)}</span>{' '}
                  <span className="text-xs text-ink/40 line-through font-normal">{formatSen(price.priceSen)}</span>
                </p>
              ) : (
                <p className="text-base font-semibold text-ink whitespace-nowrap" data-testid="card-price">
                  {price.from && <span className="text-xs font-normal text-muted">from </span>}
                  {formatSen(price.priceSen)}
                </p>
              ))}
            <StockBadge status={sellable ? status : 'out'} />
          </div>
          {product.chilled && (
            <p className="text-[10px] uppercase tracking-wider font-semibold text-[#1F4A63]" data-testid="chilled-tag">
              ❄ Chilled
            </p>
          )}
        </div>
      </button>
      <AddToCart product={product} onChooseSize={onOpen} />
    </div>
  )
}

function StockBadge({ status }: { status: ReturnType<typeof productAvailability>['status'] }) {
  if (status === 'out') return <span className="text-[10px] uppercase tracking-wider font-semibold text-[#B42318]">Out</span>
  if (status === 'low') return <span className="text-[10px] uppercase tracking-wider font-semibold text-clay">Low stock</span>
  if (status === 'in_stock') return <span className="text-[10px] uppercase tracking-wider text-[#1F7A4D]">In stock</span>
  return null
}

export default memo(ProductCard)
