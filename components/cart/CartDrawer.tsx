'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { cartLineKey } from '@/types/cart'
import type { Product } from '@/types/product'
import { cn } from '@/lib/utils/cn'
import { useCart } from '@/lib/cart/CartContext'
import { formatSen } from '@/lib/money'
import ChilledNotice from '@/components/storefront/ChilledNotice'
import { CartPromoLines, useCartPricing } from '@/components/storefront/Promotions'

/** The bag: a sheet from the bottom on phones, a side panel on wider
 *  screens. Lines with steppers, at most two "Often baked with" ideas, and
 *  one way on: Checkout. */
export default function CartDrawer() {
  const { items, subtotal, isDrawerOpen, closeDrawer, setQty, removeItem } = useCart()
  const router = useRouter()
  const hasChilled = items.some((i) => i.chilled)
  const pricing = useCartPricing()

  useEffect(() => {
    if (!isDrawerOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDrawer()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [isDrawerOpen, closeDrawer])

  const handleContinue = () => {
    closeDrawer()
    router.push('/checkout')
  }

  return (
    <div className={cn('fixed inset-0 z-[100]', isDrawerOpen ? 'visible' : 'invisible')} aria-hidden={!isDrawerOpen}>
      <div className={cn('absolute inset-0 bg-espresso/25 transition-opacity duration-300', isDrawerOpen ? 'opacity-100' : 'opacity-0')} onClick={closeDrawer} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bag"
        className={cn(
          'absolute bg-canvas flex flex-col transition-transform duration-300 ease-out',
          'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-3xl',
          'md:inset-x-auto md:right-0 md:top-0 md:bottom-0 md:max-h-none md:w-[420px] md:rounded-none',
          isDrawerOpen ? 'translate-y-0 md:translate-x-0' : 'translate-y-full md:translate-y-0 md:translate-x-full',
        )}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="md:hidden flex justify-center pt-2.5" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-espresso/15" />
        </div>
        <div className="flex items-center justify-between px-5 pt-3 pb-2 md:pt-6">
          <h2 className="font-heading text-espresso text-display-sm">Bag</h2>
          <button onClick={closeDrawer} className="-mr-2 w-11 h-11 flex items-center justify-center text-stone hover:text-espresso" aria-label="Close cart">
            <svg className="w-5 h-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>

        {items.length === 0 ? (
          <p className="px-5 pb-10 pt-2 text-[15px] text-stone">Your bag is empty.</p>
        ) : (
          <>
            <ul className="flex-1 overflow-y-auto px-5 divide-y divide-hairline">
              {items.map((item) => (
                <li key={cartLineKey(item)} className="flex gap-4 py-4">
                  <div className="relative w-16 h-20 shrink-0 overflow-hidden rounded-xl bg-studio">
                    <Image src={item.imageUrl || '/images/placeholder-product.jpg'} alt="" fill sizes="64px" className="object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] leading-snug text-espresso line-clamp-2">{item.name}</p>
                    <p className="text-[13px] text-stone tabular-nums">
                      {[item.sellUnitLabel, formatSen(Math.round(item.unitPrice * 100)), item.chilled ? 'Kept chilled' : ''].filter(Boolean).join(' · ')}
                    </p>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="inline-flex items-center h-9 rounded-full border border-espresso/15">
                        <button onClick={() => setQty(cartLineKey(item), item.qty - 1)} className="w-9 h-9 rounded-l-full text-espresso" aria-label={`Decrease quantity of ${item.name}`}>
                          −
                        </button>
                        <span className="w-6 text-center text-[14px] tabular-nums">{item.qty}</span>
                        <button onClick={() => setQty(cartLineKey(item), item.qty + 1)} className="w-9 h-9 rounded-r-full text-espresso" aria-label={`Increase quantity of ${item.name}`}>
                          +
                        </button>
                      </div>
                      <button onClick={() => removeItem(cartLineKey(item))} className="text-[13px] text-stone hover:text-espresso">
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
              <OftenBakedWith ids={items.map((i) => i.productId)} open={isDrawerOpen} />
            </ul>

            <div className="px-5 pt-4 pb-5 border-t border-hairline space-y-2">
              <div className="flex justify-between items-baseline text-espresso">
                <p className="text-[15px]">Subtotal</p>
                <p className="text-[17px] tabular-nums">RM {subtotal.toFixed(2)}</p>
              </div>
              <CartPromoLines />
              {pricing.totalDiscountSen > 0 && (
                <div className="flex justify-between items-baseline text-espresso" data-testid="cart-total">
                  <p className="text-[15px]">Total</p>
                  <p className="text-[17px] tabular-nums">RM {(pricing.totalSen / 100).toFixed(2)}</p>
                </div>
              )}
              <p className="text-[13px] text-stone" data-testid="cart-how">
                We confirm your order, you pay by DuitNow QR, then collect at the shop.
              </p>
              {hasChilled && <ChilledNotice className="rounded-xl" title="Chilled items in your bag" />}
              <button onClick={handleContinue} className="mt-2 w-full h-12 rounded-full bg-espresso text-canvas text-[15px] font-medium hover:bg-caramel transition-colors">
                Checkout
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Up to two small ideas not already in the bag, one tap to add. Chosen on
 *  the server (app/api/storefront/suggestions) from products bought
 *  together, else the same aisle. Nothing shows if there is nothing good. */
function OftenBakedWith({ ids, open }: { ids: string[]; open: boolean }) {
  const { addItem } = useCart()
  const [ideas, setIdeas] = useState<Product[]>([])
  const key = [...new Set(ids)].sort().join(',')

  useEffect(() => {
    if (!open || !key) return
    const ctrl = new AbortController()
    fetch(`/api/storefront/suggestions?ids=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then((d: { products?: Product[] }) => setIdeas(Array.isArray(d.products) ? d.products : []))
      .catch(() => {})
    return () => ctrl.abort()
  }, [open, key])

  const shown = ideas.filter((p) => !ids.includes(p.id)).slice(0, 2)
  if (shown.length === 0) return null
  return (
    <li className="py-4" data-testid="often-baked-with">
      <p className="text-[13px] text-stone mb-3">Often baked with</p>
      <div className="space-y-2">
        {shown.map((p) => {
          const price = p.sellUnits?.[0]?.priceSen ?? (p.price !== undefined ? Math.round(p.price * 100) : null)
          return (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-studio p-2 pr-2.5">
              <div className="relative w-11 h-11 shrink-0 overflow-hidden rounded-lg bg-canvas">
                <Image src={p.imageUrl || '/images/placeholder-product.jpg'} alt="" fill sizes="44px" className="object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-snug text-espresso line-clamp-1">{p.name}</p>
                {price !== null && <p className="text-[12px] text-stone tabular-nums">{formatSen(price)}</p>}
              </div>
              <button
                type="button"
                onClick={() => addItem(p, 1, undefined, { openDrawer: false })}
                className="w-11 h-11 shrink-0 rounded-full bg-espresso text-canvas flex items-center justify-center hover:bg-caramel"
                aria-label={`Add ${p.name} to bag`}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M8 3v10M3 8h10" />
                </svg>
              </button>
            </div>
          )
        })}
      </div>
    </li>
  )
}
