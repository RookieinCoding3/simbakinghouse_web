'use client'

import { thumb } from '@/lib/admin/thumb'
import { useMemo, useState } from 'react'
import type { AdminProduct } from '@/lib/admin/productsStore'
import { GOES_WITH_MAX } from '@/lib/storefront/goesWith'
import { cn } from '@/lib/utils/cn'
import { card, field, fieldLabel } from './ui'

const SHOWN = 6

/** Up to 4 products shown as "Goes well with" on this product's page and
 *  in the customer's bag. */
export default function GoesWellWith({ products, value, onChange }: { products: AdminProduct[]; value: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState('')
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const full = value.length >= GOES_WITH_MAX
  const found = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? products.filter((p) => !value.includes(p.id) && `${p.name} ${p.category}`.toLowerCase().includes(s)).slice(0, SHOWN) : []
  }, [q, products, value])

  return (
    <section className={cn(card, 'p-4 md:p-6 space-y-4')} aria-labelledby="goes-title" data-testid="goes-with-editor">
      <div>
        <h2 id="goes-title" className="text-base font-semibold text-ink">Goes well with (optional)</h2>
        <p className="text-[13px] text-muted mt-1">Shown on this product&apos;s page and in the bag. Choose up to {GOES_WITH_MAX}. Leave it empty and the shop chooses by itself.</p>
      </div>

      {value.length > 0 && (
        <ul className="divide-y divide-line border-y border-line" data-testid="goes-with-chosen">
          {value.map((id) => {
            const p = byId.get(id)
            return (
              <li key={id} className="flex items-center gap-3 py-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- product thumbnails (Storage or placeholder) */}
                <img src={thumb(p?.imageUrl || '/images/placeholder-product.jpg')} alt="" className="w-11 h-11 rounded-lg object-cover border border-line shrink-0" />
                <span className="flex-1 min-w-0 text-[15px] text-ink">
                  {p?.name ?? 'Product no longer in the list'}
                  {p && p.sellUnits.length > 1 && <span className="block text-[13px] text-muted">Has several sizes: shown on the product page, not in the bag.</span>}
                </span>
                <button type="button" onClick={() => onChange(value.filter((x) => x !== id))} className="min-h-[44px] px-2 text-sm text-[#B42318] underline underline-offset-4" aria-label={`Remove ${p?.name ?? 'product'}`}>
                  Remove
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {full ? (
        <p className="text-sm text-muted">That&apos;s {GOES_WITH_MAX}. Remove one to choose another.</p>
      ) : (
        <div>
          <label htmlFor="goes-search" className={fieldLabel}>Add a product</label>
          <input
            id="goes-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            placeholder="Type a name, like butter"
            autoComplete="off"
            className={field}
          />
          {q.trim() && (
            <ul className="mt-2 border border-line rounded-xl divide-y divide-line overflow-hidden" data-testid="goes-with-results">
              {found.length === 0 && <li className="px-4 py-3 text-sm text-muted">Nothing found.</li>}
              {found.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange([...value, p.id])
                      setQ('')
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 min-h-[52px] text-left text-[15px] text-ink hover:bg-sand"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- product thumbnails (Storage or placeholder) */}
                    <img src={thumb(p.imageUrl)} alt="" className="w-9 h-9 rounded-lg object-cover border border-line shrink-0" />
                    <span className="flex-1 min-w-0">{p.name}</span>
                    <span className="text-sm font-semibold">Add</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
