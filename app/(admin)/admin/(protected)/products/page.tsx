'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { cn } from '@/lib/utils/cn'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { useAdminProducts, retryProducts, type AdminProduct } from '@/lib/admin/productsStore'
import { refreshShopSoon } from '@/lib/admin/refreshShop'
import { thumb } from '@/lib/admin/thumb'
import { formatSen } from '@/lib/money'
import { darkButton, field, lineButton } from '@/components/admin/ui'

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
  const [error, setError] = useState<string | null>(null)
  const [bestOnly, setBestOnly] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!products) return []
    const list = bestOnly ? products.filter((p) => p.isBestSeller) : products
    if (!q) return list
    return list.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
  }, [products, search, bestOnly])

  // The live list shows a tap at once and takes it back if saving fails, so
  // several products can be switched one after another without waiting.
  const save = async (product: AdminProduct, change: Record<string, boolean>) => {
    setError(null)
    try {
      await updateDoc(doc(db, 'products', product.id), change)
      refreshShopSoon()
    } catch {
      setError(`${product.name} was not saved. Check your connection and try again.`)
    }
  }
  // `featured` is the older name for the same flag: kept in step.
  const toggleBest = (p: AdminProduct) => save(p, { isBestSeller: !p.isBestSeller, featured: !p.isBestSeller })
  const toggleStock = (p: AdminProduct) => save(p, { inStock: !p.inStock })

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h1 className="font-heading text-ink text-2xl md:text-3xl">Products</h1>
        <Link href="/admin/drafts" className={cn(lineButton, 'ml-auto')}>
          Complete details
        </Link>
        <Link
          href="/admin/products/new"
          className={darkButton}
        >
          Add product
        </Link>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={products ? `Search ${products.length} products` : 'Search products'}
        className={cn(field, 'mb-3')}
      />
      <label className="inline-flex items-center gap-3 text-[15px] text-ink mb-4 min-h-[44px]">
        <input type="checkbox" checked={bestOnly} onChange={(e) => setBestOnly(e.target.checked)} className="w-5 h-5" />
        Best sellers only
      </label>

      {status === 'error' && !products && (
        <div role="alert" className="py-12 text-center space-y-4">
          <p className="text-sm text-ink">Could not load products.</p>
          <button onClick={retryProducts} className={darkButton}>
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
          {error && <p role="alert" className="text-[15px] text-[#B42318] bg-[#FEF3F2] rounded-xl px-4 py-3 mb-3">{error}</p>}
          {stale && <p className="text-[11px] text-muted mb-2">Refreshing…</p>}
          {filtered.length === 0 && <p className="text-sm text-muted py-6">No products match.</p>}
          <ul className="bg-white border border-line rounded-2xl divide-y divide-line">
            {filtered.map((product) => (
              <li key={product.id} className="flex items-center gap-2 sm:gap-3 p-3 sm:px-4">
                {/* eslint-disable-next-line @next/next/no-img-element -- already a small cached copy */}
                <img
                  src={thumb(product.imageUrl)}
                  width={48}
                  height={48}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="w-12 h-12 rounded-lg object-cover border border-line flex-shrink-0 bg-sand"
                />
                <Link href={`/admin/products/${product.id}`} prefetch={false} className="flex-1 min-w-0">
                  <p className="text-[15px] font-medium text-ink line-clamp-2">{product.name}</p>
                  <p className="text-sm text-muted truncate">
                    {priceLine(product)}
                    {product.category && ` · ${product.category}`}
                    {product.sortOrder !== null && ` · #${product.sortOrder}`}
                  </p>
                </Link>
                <button
                  onClick={() => toggleBest(product)}
                  disabled={stale}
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
                    href="/admin/stock"
                    prefetch={false}
                    data-testid="managed-status"
                    className={cn(
                      'inline-flex items-center justify-center rounded-xl min-h-[44px] w-[104px] text-sm font-semibold flex-shrink-0',
                      product.stockStatus === 'out' ? 'bg-[#FEF3F2] text-[#B42318]' : product.stockStatus === 'low' ? 'bg-[#FFF6E5] text-[#93370D]' : 'bg-[#E7F3EC] text-[#1F5E3B]'
                    )}
                  >
                    {product.stockStatus ? STATUS_LABEL[product.stockStatus] : 'Managed'}
                  </Link>
                ) : (
                  <button
                    onClick={() => toggleStock(product)}
                    disabled={stale}
                    className={cn(
                      'rounded-xl min-h-[44px] w-[104px] text-sm font-semibold flex-shrink-0 transition-colors disabled:opacity-50',
                      product.inStock ? 'bg-[#E7F3EC] text-[#1F5E3B]' : 'bg-[#FEF3F2] text-[#B42318]'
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
