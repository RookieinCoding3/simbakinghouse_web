'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import type { Product } from '@/types/product'
import { logProductView, logOrderIntent } from '@/lib/firebase/analytics'
import { useCart } from '@/lib/cart/CartContext'
import { productAvailability, onlineUnits, STOCK_LABEL } from '@/lib/productView'
import { formatSen } from '@/lib/money'
import { cn } from '@/lib/utils/cn'
import ChilledNotice from '@/components/storefront/ChilledNotice'
import { PromoBadge, useProductPromo } from '@/components/storefront/Promotions'
import { useStorefrontSettings, waLink } from '@/components/storefront/StorefrontSettings'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { NO_REFUNDS_TEXT } from '@/lib/site'

interface ProductModalProps {
  product: Product | null
  isOpen: boolean
  onClose: () => void
}

/** Product details: a bottom sheet on phones, a centred panel on wider screens. */
export default function ProductModal({ product, isOpen, onClose }: ProductModalProps) {
  const lastLoggedProductId = useRef<string | null>(null)
  const { addItem } = useCart()
  const { whatsappNumber } = useStorefrontSettings()
  const [qty, setQty] = useState(1)
  const [unitId, setUnitId] = useState<string | null>(null)

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  useEffect(() => {
    if (isOpen && product && product.id !== lastLoggedProductId.current) {
      lastLoggedProductId.current = product.id
      logProductView(product.id, product.name, product.category)
    }
  }, [isOpen, product])

  useEffect(() => {
    setQty(1)
    setUnitId(null)
  }, [product?.id])

  const units = product ? onlineUnits(product) : []
  const unit = units.find((u) => u.id === unitId) ?? units[0] ?? null
  const { salePriceSen } = useProductPromo(product?.id ?? '', unit?.priceSen ?? null)

  if (!isOpen || !product) return null

  const { sellable, status } = productAvailability(product)
  const canAdd = sellable && unit !== null

  const handleAddToCart = () => {
    if (!unit) return
    logOrderIntent(product.id, product.name, unit.priceSen / 100)
    addItem(product, qty, unit)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center md:p-4" role="dialog" aria-modal="true" aria-label={product.name}>
      <div className="absolute inset-0 bg-ink/50 animate-fade-in" onClick={onClose} aria-hidden="true" />

      <div className="relative bg-paper shadow-2xl w-full md:max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-2xl md:rounded-none animate-scale-in" data-testid="product-modal">
        <div className="md:hidden sticky top-0 z-10 flex justify-center pt-2 pb-1 bg-paper">
          <span className="w-10 h-1 rounded-full bg-line" aria-hidden="true" />
        </div>
        <button
          onClick={onClose}
          className="absolute top-3 right-3 z-20 bg-paper/90 hover:bg-white text-ink border border-line rounded-full w-10 h-10 flex items-center justify-center"
          aria-label="Close"
        >
          <svg className="w-5 h-5" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" stroke="currentColor">
            <path d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="grid md:grid-cols-2">
          <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[420px] bg-white border-b md:border-b-0 md:border-r border-line">
            <Image src={product.imageUrl || '/images/placeholder-product.jpg'} alt={product.name} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-contain" priority />
          </div>

          <div className="flex flex-col p-5 md:p-7 gap-4">
            <div className="space-y-2">
              <PromoBadge productId={product.id} className="inline-block" />
              <h2 className="font-heading text-ink text-3xl leading-tight pr-10">{product.name}</h2>
              <div className="flex items-baseline gap-3">
                {unit &&
                  (salePriceSen === null ? (
                    <span className="text-2xl font-semibold text-ink" data-testid="modal-price">{formatSen(unit.priceSen)}</span>
                  ) : (
                    <span className="text-2xl font-semibold" data-testid="modal-sale-price">
                      <span className="text-[#B42318]">{formatSen(salePriceSen)}</span>{' '}
                      <span className="text-base text-ink/40 line-through font-normal">{formatSen(unit.priceSen)}</span>
                    </span>
                  ))}
                {unit?.label && <span className="text-sm text-muted">{unit.label}</span>}
              </div>
              {(!sellable || (status && STOCK_LABEL[status])) && (
                <p className={cn('text-xs uppercase tracking-widest font-semibold', !sellable ? 'text-[#B42318]' : status === 'low' ? 'text-clay' : 'text-[#1F7A4D]')} data-testid="stock-status">
                  {!sellable ? 'Out of stock' : STOCK_LABEL[status!]}
                </p>
              )}
            </div>

            {product.chilled && <ChilledNotice />}

            {product.description && <p className="text-ink/75 leading-relaxed text-sm whitespace-pre-line">{product.description}</p>}

            {product.mentorNote && (
              <p className="bg-sand border-l-2 border-clay p-3 text-sm text-ink/80">
                <span className="font-semibold">Sim&apos;s tip:</span> {product.mentorNote}
              </p>
            )}

            {product.alsoNeed?.trim() && (
              <div className="text-sm text-ink/80" data-testid="also-need">
                <span className="block text-[10px] uppercase tracking-widest text-ink/50 mb-1">You will also need</span>
                {product.alsoNeed}
              </div>
            )}

            {units.length > 1 && (
              <div role="radiogroup" aria-label="Size">
                <span className="block text-[10px] uppercase tracking-widest text-ink/50 mb-2">Size</span>
                <div className="flex flex-wrap gap-2">
                  {units.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      role="radio"
                      aria-checked={unit?.id === u.id}
                      onClick={() => setUnitId(u.id)}
                      className={cn('px-3 min-h-[44px] text-sm border transition-colors', unit?.id === u.id ? 'border-ink bg-ink text-paper' : 'border-line text-ink hover:border-ink')}
                    >
                      {u.label} · {formatSen(u.priceSen)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {product.hasWholesale && (
              <p className="text-xs text-ink/60">
                Bigger wholesale sizes are sold in the shop —{' '}
                <a
                  href={waLink(whatsappNumber, `Hi Sim Baking House, I'd like to ask about wholesale ${product.name}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-clay"
                >
                  ask us on WhatsApp
                </a>
                .
              </p>
            )}

            <div className="mt-auto pt-4 border-t border-line space-y-3 sticky bottom-0 bg-paper pb-[max(0.25rem,env(safe-area-inset-bottom))]" data-testid="modal-buy">
              {canAdd ? (
                <div className="flex gap-3">
                  <div className="flex items-center border border-ink h-12">
                    <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-11 h-full text-lg" aria-label="Decrease quantity">
                      −
                    </button>
                    <span className="w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
                    <button onClick={() => setQty((q) => Math.min(99, q + 1))} className="w-11 h-full text-lg" aria-label="Increase quantity">
                      +
                    </button>
                  </div>
                  <button
                    onClick={handleAddToCart}
                    className="flex-1 h-12 bg-ink hover:bg-clay text-paper text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
                    data-testid="modal-add"
                  >
                    Add to cart · {formatSen((salePriceSen ?? unit!.priceSen) * qty)}
                  </button>
                </div>
              ) : (
                <button disabled className="w-full h-12 bg-sand text-ink/50 text-xs font-semibold uppercase tracking-[0.16em]">
                  Out of stock
                </button>
              )}
              <a
                href={waLink(whatsappNumber, `Hi Sim, I have a question about ${product.name}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs text-[#1F7A4D] font-semibold"
                data-testid="product-ask-sim"
              >
                <WhatsAppIcon className="w-4 h-4" />
                Questions about this product? Ask on WhatsApp
              </a>
              <p className="text-[11px] text-muted" data-testid="returns-note">
                {NO_REFUNDS_TEXT}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
