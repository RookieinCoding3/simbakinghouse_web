'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { cn } from '@/lib/utils/cn'
import { useCart } from '@/lib/cart/CartContext'
import { useCartPricing } from './Promotions'

// Phone only: invisible until something is in the bag, then a frosted
// espresso pill glides up above the home indicator. A spacer of the same
// height is added at the end of the page so it never covers content.
const BAR_PX = 56
const GAP_PX = 12

export default function MobileCartBar() {
  const { itemCount, subtotal, isDrawerOpen, openDrawer } = useCart()
  const pricing = useCartPricing()
  const pathname = usePathname()
  const router = useRouter()
  const visible = itemCount > 0 && !isDrawerOpen && pathname !== '/checkout' && !pathname.startsWith('/order/')
  const total = pricing.totalDiscountSen > 0 ? pricing.totalSen / 100 : subtotal

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--mobile-cart-bar-h', visible ? `calc(${BAR_PX + GAP_PX * 2}px + env(safe-area-inset-bottom))` : '0px')
    return () => root.style.setProperty('--mobile-cart-bar-h', '0px')
  }, [visible])

  if (itemCount === 0 || pathname === '/checkout' || pathname.startsWith('/order/')) return null
  return (
    <>
      {visible && <div className="md:hidden" style={{ height: `calc(${BAR_PX + GAP_PX * 2}px + env(safe-area-inset-bottom))` }} aria-hidden="true" data-testid="mobile-cart-spacer" />}
      <div
        className={cn(
          'md:hidden fixed inset-x-3 z-[60] transition-[transform,opacity] duration-300 ease-out',
          visible ? 'translate-y-0 opacity-100' : 'translate-y-[140%] opacity-0 pointer-events-none',
        )}
        style={{ bottom: `calc(${GAP_PX}px + env(safe-area-inset-bottom))` }}
        data-testid="mobile-cart-bar"
      >
        <div className="flex items-center rounded-full bg-espresso/90 backdrop-blur-md text-canvas shadow-[0_8px_24px_-8px_rgba(35,23,18,0.45)]" style={{ height: BAR_PX }}>
          <button type="button" onClick={openDrawer} className="flex-1 min-w-0 h-full pl-5 text-left text-[15px] tabular-nums" aria-label="Open bag">
            {itemCount === 1 ? '1 item' : `${itemCount} items`} · RM {total.toFixed(2)}
          </button>
          <button
            type="button"
            onClick={() => router.push('/checkout')}
            className="h-11 mr-1.5 rounded-full bg-canvas text-espresso px-5 text-[15px] font-medium"
            data-testid="mobile-cart-checkout"
          >
            Order now
          </button>
        </div>
      </div>
    </>
  )
}
