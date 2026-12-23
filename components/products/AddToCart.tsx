'use client'

import Link from 'next/link'
import type { Product } from '@/types/product'
import { cartLineKey } from '@/types/cart'
import { cn } from '@/lib/utils/cn'
import { useCart } from '@/lib/cart/CartContext'
import { onlineUnits, productAvailability } from '@/lib/productView'
import { productPath } from '@/lib/storefront/paths'

/**
 * One tap adds, then the same spot becomes a − qty + stepper. Adding here
 * does not open the bag: the header dot and the floating bag bar show the
 * change, so a customer can keep browsing. Products sold in several sizes
 * go to their page to pick one.
 *
 *   circle  44px round button in a grid card's corner
 *   pill    "+ Add" pill (Signature Picks, related products)
 */
export default function AddToCart({ product, variant = 'circle', className }: { product: Product; variant?: 'circle' | 'pill'; className?: string }) {
  const { addItem, setQty, qtyOf } = useCart()
  const { sellable } = productAvailability(product)
  const units = onlineUnits(product)
  const round = variant === 'circle'

  if (!sellable || units.length === 0) {
    return round ? null : <span className={cn('inline-flex h-11 items-center text-sm text-stone', className)}>Out of stock</span>
  }

  if (units.length > 1) {
    return (
      <Link
        href={productPath(product)}
        prefetch={false}
        className={cn(
          'inline-flex items-center justify-center bg-espresso text-canvas hover:bg-caramel transition-colors',
          round ? 'h-11 rounded-full px-4 text-[13px] font-medium' : 'h-11 rounded-full px-5 text-sm font-medium',
          className,
        )}
        aria-label={`Choose a size of ${product.name}`}
        data-testid="choose-size"
      >
        Sizes
      </Link>
    )
  }

  const key = cartLineKey({ productId: product.id })
  const qty = qtyOf(product.id, '')
  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={() => addItem(product, 1, undefined, { openDrawer: false })}
        className={cn(
          'inline-flex items-center justify-center bg-espresso text-canvas hover:bg-caramel active:scale-95 transition',
          round ? 'h-11 w-11 rounded-full' : 'h-11 rounded-full px-5 gap-1.5 text-sm font-medium',
          className,
        )}
        aria-label={`Add ${product.name} to bag`}
        data-testid="quick-add"
      >
        <PlusIcon />
        {!round && <span>Add</span>}
      </button>
    )
  }
  return (
    <div
      className={cn('inline-flex items-center h-11 rounded-full bg-espresso text-canvas animate-stepper-in', className)}
      data-testid="qty-stepper"
    >
      <button type="button" onClick={() => setQty(key, qty - 1)} className="h-11 w-10 flex items-center justify-center rounded-l-full hover:bg-caramel transition-colors" aria-label={`Remove one ${product.name}`}>
        <MinusIcon />
      </button>
      <span className="min-w-[1.5rem] text-center text-sm font-medium tabular-nums" aria-live="polite" data-testid="qty-value">
        {qty}
      </span>
      <button type="button" onClick={() => setQty(key, qty + 1)} className="h-11 w-10 flex items-center justify-center rounded-r-full hover:bg-caramel transition-colors" aria-label={`Add one more ${product.name}`}>
        <PlusIcon />
      </button>
    </div>
  )
}

function PlusIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M8 3v10M3 8h10" />
    </svg>
  )
}

function MinusIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M3 8h10" />
    </svg>
  )
}
