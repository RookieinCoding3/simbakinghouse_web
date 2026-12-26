'use client'

import { useEffect, useRef, useState } from 'react'
import type { Product } from '@/types/product'
import { logProductView, logOrderIntent } from '@/lib/firebase/analytics'
import { useCart } from '@/lib/cart/CartContext'
import { productAvailability, onlineUnits, STOCK_LABEL } from '@/lib/productView'
import { formatSen } from '@/lib/money'
import { cn } from '@/lib/utils/cn'
import ChilledNotice from '@/components/storefront/ChilledNotice'
import { PromoBadge, useProductPromo } from '@/components/storefront/Promotions'
import { useStorefrontSettings } from '@/components/storefront/StorefrontSettings'
import { askBigger, askProduct, askSoldOut, waLink } from '@/lib/storefront/ask'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { NO_REFUNDS_TEXT } from '@/lib/site'

/** Price, size, quantity and Add to bag on a product's page. */
export default function ProductPurchase({ product }: { product: Product }) {
  const { addItem, openDrawer } = useCart()
  const { whatsappNumber } = useStorefrontSettings()
  const [qty, setQty] = useState(1)
  const [unitId, setUnitId] = useState<string | null>(null)
  const [added, setAdded] = useState(false)
  const logged = useRef(false)
  const units = onlineUnits(product)
  const unit = units.find((u) => u.id === unitId) ?? units[0] ?? null
  const { salePriceSen } = useProductPromo(product.id, unit?.priceSen ?? null)
  const { sellable, status } = productAvailability(product)
  const canAdd = sellable && unit !== null

  useEffect(() => {
    if (logged.current) return
    logged.current = true
    logProductView(product.id, product.name, product.category)
  }, [product])

  const add = () => {
    if (!unit) return
    logOrderIntent(product.id, product.name, unit.priceSen / 100)
    addItem(product, qty, unit, { openDrawer: false })
    setAdded(true)
    setQty(1)
  }

  return (
    <div className="space-y-6" data-testid="product-purchase">
      <div className="space-y-2">
        <PromoBadge productId={product.id} className="inline-block rounded-full !shadow-none" />
        <div className="flex items-baseline gap-3">
          {unit &&
            (salePriceSen === null ? (
              <span className="text-[22px] text-espresso tabular-nums" data-testid="modal-price">
                {formatSen(unit.priceSen)}
              </span>
            ) : (
              <span className="text-[22px] tabular-nums" data-testid="modal-sale-price">
                <span className="text-caramel">{formatSen(salePriceSen)}</span>{' '}
                <span className="text-base text-stone/70 line-through">{formatSen(unit.priceSen)}</span>
              </span>
            ))}
          {units.length > 1 && unit?.label && <span className="text-[15px] text-stone">{unit.label}</span>}
        </div>
        {sellable && status && STOCK_LABEL[status] && (
          <p className="text-[14px] text-stone" data-testid="stock-status">
            {status === 'low' ? 'A few left' : STOCK_LABEL[status]}
          </p>
        )}
      </div>

      {units.length > 1 && (
        <div role="radiogroup" aria-label="Size">
          <p className="text-[13px] text-stone mb-2">Size</p>
          <div className="flex flex-wrap gap-2">
            {units.map((u) => (
              <button
                key={u.id}
                type="button"
                role="radio"
                aria-checked={unit?.id === u.id}
                onClick={() => setUnitId(u.id)}
                className={cn(
                  'h-11 rounded-full px-4 text-[14px] border transition-colors tabular-nums',
                  unit?.id === u.id ? 'border-espresso bg-espresso text-canvas' : 'border-espresso/20 text-espresso hover:border-espresso',
                )}
              >
                {u.label} · {formatSen(u.priceSen)}
              </button>
            ))}
          </div>
        </div>
      )}

      {product.chilled && <ChilledNotice className="rounded-xl" />}

      {canAdd ? (
        <div className="flex gap-3" data-testid="modal-buy">
          <div className="flex items-center h-12 rounded-full border border-espresso/20">
            <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-11 h-full rounded-l-full text-lg text-espresso" aria-label="Decrease quantity">
              −
            </button>
            <span className="w-7 text-center text-[15px] tabular-nums">{qty}</span>
            <button type="button" onClick={() => setQty((q) => Math.min(99, q + 1))} className="w-11 h-full rounded-r-full text-lg text-espresso" aria-label="Increase quantity">
              +
            </button>
          </div>
          <button
            type="button"
            onClick={add}
            className="flex-1 h-12 whitespace-nowrap rounded-full bg-espresso text-canvas text-[15px] font-medium hover:bg-caramel transition-colors tabular-nums"
            data-testid="modal-add"
          >
            Add to bag{qty > 1 && ` · ${formatSen((salePriceSen ?? unit!.priceSen) * qty)}`}
          </button>
        </div>
      ) : (
        <p className="h-12 rounded-full bg-studio text-stone text-[15px] flex items-center justify-center" data-testid="stock-status">
          Out of stock
        </p>
      )}
      {added && (
        <p className="text-[14px] text-stone" role="status">
          Added.{' '}
          <button type="button" onClick={openDrawer} className="text-espresso underline decoration-espresso/25 underline-offset-4">
            View bag
          </button>
        </p>
      )}

      {product.hasWholesale && (
        <p className="text-[14px] text-stone">
          Bigger sizes in the shop.{' '}
          <a
            href={waLink(whatsappNumber, askBigger(product))}
            target="_blank"
            rel="noopener noreferrer"
            className="text-espresso underline decoration-espresso/25 underline-offset-4"
          >
            Ask on WhatsApp
          </a>
        </p>
      )}
      <a
        href={waLink(whatsappNumber, sellable ? askProduct(product, units.length > 1 ? unit?.label : undefined) : askSoldOut(product))}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-[14px] text-espresso"
        data-testid="product-ask-sim"
      >
        <WhatsAppIcon className="w-4 h-4" />
        {sellable ? 'Ask on WhatsApp' : "Ask when it's back"}
      </a>
      <p className="text-[13px] text-stone" data-testid="returns-note">
        {NO_REFUNDS_TEXT}
      </p>
    </div>
  )
}
