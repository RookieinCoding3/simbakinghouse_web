'use client'

import { useCart } from '@/lib/cart/CartContext'

/** The bag. A quiet count dot appears only once something is in it. */
export default function CartButton() {
  const { itemCount, openDrawer } = useCart()

  return (
    <button
      type="button"
      onClick={openDrawer}
      className="relative w-11 h-11 flex items-center justify-center text-espresso hover:text-caramel transition-colors"
      aria-label={itemCount > 0 ? `Bag, ${itemCount} item${itemCount === 1 ? '' : 's'}` : 'Bag, empty'}
      data-testid="header-bag"
    >
      <svg className="w-5 h-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6.5h12l-.9 10.2a1 1 0 0 1-1 .9H5.9a1 1 0 0 1-1-.9L4 6.5z" />
        <path d="M7.25 8.5V5.75a2.75 2.75 0 0 1 5.5 0V8.5" strokeLinecap="round" />
      </svg>
      {itemCount > 0 && (
        <span
          className="absolute top-[7px] right-[5px] min-w-[16px] h-4 px-1 rounded-full bg-caramel text-canvas text-[11px] font-semibold leading-4 text-center tabular-nums"
          aria-hidden="true"
        >
          {itemCount}
        </span>
      )}
    </button>
  )
}
