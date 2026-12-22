'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { cn } from '@/lib/utils/cn'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { useAdminProducts, retryProducts, type AdminProduct } from '@/lib/admin/productsStore'
import { formatSen } from '@/lib/money'

const STATUS_LABEL = { in_stock: 'In stock', low: 'Low', out: 'Out' } as const

/** "RM 6.50", "From RM 3.50" for several sizes, or a note when a product has no price (hidden from the shop). */
function priceLine(p: AdminProduct): string {
  const priced = p.sellUnits.map((u) => u.priceSen).filter((s): s is number => s !== null)
  if (priced.length === 0) return 'No price: hidden from the shop'
  const min = Math.min(...priced)
  return p.sellUnits.length > 1 ? `From ${formatSen(min)}` : formatSen(min)
}

export default function AdminProductsPage() {
  const { user } = useAdminSession()
  const { products, status, stale } = useAdminProducts(!!user)
  const [search, setSearch] = useState('')
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [bestOnly, setBestOnly] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!products) return []
    const list = bestOnly ? products.filter((p) => p.isBestSeller) : products
    if (!q) return list
    return list.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
  }, [products, search, bestOnly])

  // `featured` is the older name for the same flag: kept in step.
  const toggleBest = async (id: string, isBest: boolean) => {
    setTogglingId(id)
    try {
      await updateDoc(doc(db, 'products', id), { isBestSeller: !isBest, featured: !isBest })
    } catch {
      // The live listener keeps the list in sync with reality either way.
    } finally {
      setTogglingId(null)
    }
  }

  const toggleStock = async (id: string, inStock: boolean) => {
    setTogglingId(id)
    try {
      await updateDoc(doc(db, 'products', id), { inStock: !inStock })
    } catch {
      // The live listener keeps the list in sync with reality either way.
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-heading text-ink text-2xl md:text-3xl">Products</h1>
        <Link href="/admin/drafts" className="ml-auto text-xs uppercase tracking-widest text-clay hover:text-clay/80 py-2.5">
          Complete details
        </Link>
        <Link
          href="/admin/products/new"
          className="bg-ink hover:bg-clay text-paper text-xs uppercase tracking-widest font-medium px-4 py-2.5 transition-colors"
        >
          Add product
        </Link>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={products ? `Search ${products.length} products` : 'Search products'}
        className="w-full bg-white border border-line py-3 px-4 text-base mb-3 focus:outline-none focus:border-ink/40"
      />
      <label className="inline-flex items-center gap-2 text-sm text-ink mb-4">
        <input type="checkbox" checked={bestOnly} onChange={(e) => setBestOnly(e.target.checked)} className="w-5 h-5" />
        Best sellers only
      </label>

      {status === 'error' && !products && (
        <div role="alert" className="py-12 text-center space-y-4">
          <p className="text-sm text-ink">Could not load products.</p>
          <button onClick={retryProducts} className="bg-ink text-paper text-xs uppercase tracking-widest px-5 py-3">
            Retry
          </button>
        </div>
      )}

      {!products && status !== 'error' && (
        <div className="space-y-3 animate-pulse" aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-14 bg-sand/70 rounded" />
          ))}
        </div>
      )}

      {products && (
        <>
          {stale && <p className="text-[11px] text-muted mb-2">Refreshing…</p>}
          {filtered.length === 0 && <p className="text-sm text-muted py-6">No products match.</p>}
          <ul className="divide-y divide-line border-y border-line">
            {filtered.map((product) => (
              <li key={product.id} className="flex items-center gap-3 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- small admin thumbnail, loaded straight from Storage, not via Vercel */}
                <img
                  src={product.imageUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="w-12 h-12 object-cover border border-line flex-shrink-0 bg-sand"
                />
                <Link href={`/admin/products/${product.id}`} prefetch={false} className="flex-1 min-w-0">
                  <p className="text-sm text-ink truncate">{product.name}</p>
                  <p className="text-xs text-muted truncate">
                    {priceLine(product)}
                    {product.category && ` · ${product.category}`}
                    {product.sortOrder !== null && ` · #${product.sortOrder}`}
                  </p>
                </Link>
                <button
                  onClick={() => toggleBest(product.id, product.isBestSeller)}
                  disabled={togglingId === product.id || stale}
                  aria-pressed={product.isBestSeller}
                  aria-label={product.isBestSeller ? `${product.name}: best seller (tap to remove)` : `Mark ${product.name} as a best seller`}
                  title="Best seller"
                  data-testid="best-toggle"
                  className={cn('w-11 h-11 flex-shrink-0 flex items-center justify-center text-xl disabled:opacity-50', product.isBestSeller ? 'text-[#D9A400]' : 'text-ink/25 hover:text-ink/50')}
                >
                  {product.isBestSeller ? '★' : '☆'}
                </button>
                {product.config.managed ? (
                  // Managed: status comes from the stock numbers, not a toggle.
                  <Link
                    href={`/admin/stock/${product.id}`}
                    prefetch={false}
                    data-testid="managed-status"
                    className={cn(
                      'text-[10px] uppercase tracking-widest font-medium px-3 py-2.5 flex-shrink-0',
                      product.stockStatus === 'out' ? 'bg-clay/10 text-clay' : product.stockStatus === 'low' ? 'bg-amber-100 text-amber-900' : 'bg-sand text-ink'
                    )}
                  >
                    {product.stockStatus ? STATUS_LABEL[product.stockStatus] : 'Managed'}
                  </Link>
                ) : (
                  <button
                    onClick={() => toggleStock(product.id, product.inStock)}
                    disabled={togglingId === product.id || stale}
                    className={cn(
                      'text-[10px] uppercase tracking-widest font-medium px-3 py-2.5 flex-shrink-0 transition-colors disabled:opacity-50',
                      product.inStock ? 'bg-sand text-ink' : 'bg-clay/10 text-clay'
                    )}
                  >
                    {product.inStock ? 'In stock' : 'Out of stock'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
