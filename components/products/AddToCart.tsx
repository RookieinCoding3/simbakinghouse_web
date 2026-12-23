'use client'

import type { Product } from '@/types/product'
import { cartLineKey } from '@/types/cart'
import { cn } from '@/lib/utils/cn'
import { useCart } from '@/lib/cart/CartContext'
import { onlineUnits, productAvailability } from '@/lib/productView'

/**
 * One-tap add, then a − qty + stepper, right on a product card. Adding here
 * does not open the cart drawer: the header badge and the sticky cart bar
 * show the change, so a customer can keep tapping down the list. Products
 * sold in several sizes open the product drawer to pick one.
 */
export default function AddToCart({
  product,
  onChooseSize,
  className,
}: {
  product: Product
  onChooseSize?: () => void
  className?: string
}) {
  const { addItem, setQty, qtyOf } = useCart()
  const { sellable } = productAvailability(product)
  const units = onlineUnits(product)
  const stop = (e: React.MouseEvent) => e.stopPropagation()

  if (!sellable || units.length === 0) {
    return (
      <span className={cn('flex items-center justify-center h-10 text-[11px] uppercase tracking-widest text-ink/50 border border-line bg-paper', className)}>
        Out of stock
      </span>
    )
  }

  if (units.length > 1) {
    const inCart = qtyOf(product.id)
    return (
      <button
        type="button"
        onClick={(e) => {
          stop(e)
          onChooseSize?.()
        }}
        className={cn('w-full h-10 border border-ink text-ink text-xs font-semibold uppercase tracking-[0.14em] hover:bg-sand', className)}
        data-testid="choose-size"
      >
        {inCart > 0 ? `${inCart} in cart · Sizes` : 'Choose size'}
      </button>
    )
  }

  const key = cartLineKey({ productId: product.id })
  const qty = qtyOf(product.id, '')
  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={(e) => {
          stop(e)
          addItem(product, 1, undefined, { openDrawer: false })
        }}
        className={cn('w-full h-10 bg-ink hover:bg-clay text-paper text-xs font-semibold uppercase tracking-[0.14em] transition-colors', className)}
        aria-label={`Add ${product.name} to cart`}
        data-testid="quick-add"
      >
        + Add
      </button>
    )
  }
  return (
    <div className={cn('flex items-center h-10 border border-ink bg-paper', className)} onClick={stop} data-testid="qty-stepper">
      <button
        type="button"
        onClick={() => setQty(key, qty - 1)}
        className="w-10 h-full flex items-center justify-center text-lg text-ink hover:bg-sand"
        aria-label={`Remove one ${product.name}`}
      >
        −
      </button>
      <span className="flex-1 text-center text-sm font-semibold tabular-nums" aria-live="polite" data-testid="qty-value">
        {qty}
      </span>
      <button
        type="button"
        onClick={() => setQty(key, qty + 1)}
        className="w-10 h-full flex items-center justify-center text-lg text-ink hover:bg-sand"
        aria-label={`Add one more ${product.name}`}
      >
        +
      </button>
    </div>
  )
}
