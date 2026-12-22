'use client'

import { useState, useCallback, useMemo, useRef, useEffect } from 'react'
import type { Product } from '@/types/product'
import { getUniqueCategoriesFromProducts } from '@/lib/firebase/categories'
import { logSearchQuery, logCategoryFilter } from '@/lib/firebase/analytics'
import ProductCard from '@/components/products/ProductCard'
import ProductModal from '@/components/products/ProductModal'
import { matchesSearch } from '@/lib/storefront/search'
import { COLLECTIONS, readCollections } from '@/lib/storefront/collections'
import { isBestSeller } from '@/lib/productView'
import { cn } from '@/lib/utils/cn'
import { useStorefrontSettings, waLink } from '@/components/storefront/StorefrontSettings'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'

const BEST = '__best'
type Tab = { id: string; label: string }

/**
 * The shop: a sticky bar (instant search + category tabs) over a 2-column
 * phone grid. Products arrive already sorted (best sellers first, then
 * Sim's display order) from fetchProducts.
 */
export default function ProductsPageClient({ initialProducts: products }: { initialProducts: Product[] }) {
  const [tab, setTab] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const { whatsappNumber } = useStorefrontSettings()
  const searchLogTimer = useRef<NodeJS.Timeout | null>(null)

  const categories = useMemo(() => getUniqueCategoriesFromProducts(products), [products])
  const collections = useMemo(() => COLLECTIONS.filter((c) => products.some((p) => p.collections?.includes(c.id))), [products])
  const hasBest = useMemo(() => products.some(isBestSeller), [products])
  const tabs: Tab[] = useMemo(
    () => [
      ...(hasBest ? [{ id: BEST, label: '★ Best sellers' }] : []),
      ...collections.map((c) => ({ id: `col:${c.id}`, label: c.title })),
      ...categories.map((c) => ({ id: `cat:${c}`, label: c })),
    ],
    [hasBest, collections, categories],
  )

  // ?search= (sitelinks search box), ?category=, ?collection=, ?product=.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const q = params.get('search')
    if (q) setSearchQuery(q)
    const cat = params.get('category')
    if (cat && products.some((p) => p.category === cat)) setTab(`cat:${cat}`)
    const c = readCollections([params.get('collection')])[0]
    if (c) setTab(`col:${c}`)
    if (params.get('best') === '1') setTab(BEST)
    const pid = params.get('product')
    const p = pid ? products.find((x) => x.id === pid) : undefined
    if (p) setSelectedProduct(p)
  }, [products])

  useEffect(() => {
    if (searchLogTimer.current) clearTimeout(searchLogTimer.current)
    if (searchQuery.trim().length >= 2) searchLogTimer.current = setTimeout(() => logSearchQuery(searchQuery), 1500)
    return () => {
      if (searchLogTimer.current) clearTimeout(searchLogTimer.current)
    }
  }, [searchQuery])

  const filtered = useMemo(() => {
    let result = products
    if (tab === BEST) result = result.filter(isBestSeller)
    else if (tab?.startsWith('cat:')) result = result.filter((p) => p.category === tab.slice(4))
    else if (tab?.startsWith('col:')) result = result.filter((p) => p.collections?.includes(tab.slice(4)))
    if (searchQuery.trim()) result = result.filter((p) => matchesSearch(p, searchQuery))
    return result
  }, [products, tab, searchQuery])

  const selectTab = useCallback((id: string | null) => {
    setTab(id)
    if (id?.startsWith('cat:')) logCategoryFilter(id.slice(4))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  const closeModal = useCallback(() => setSelectedProduct(null), [])
  const q = searchQuery.trim()

  return (
    <main className="min-h-screen bg-paper">
      <div className="sticky top-[calc(4rem_+_var(--test-banner-h,0px))] z-30 bg-paper/95 backdrop-blur-sm border-b border-line" data-testid="shop-toolbar">
        <div className="max-w-7xl mx-auto px-4 md:px-6 pt-3 pb-2 space-y-2">
          <div className="relative">
            <label htmlFor="product-search" className="sr-only">
              Search products
            </label>
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink/40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" d="M21 21l-4.3-4.3M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
            </svg>
            <input
              id="product-search"
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search flour, butter, premix…"
              data-testid="product-search"
              className="w-full bg-white border border-line h-11 pl-9 pr-10 text-base text-ink placeholder:text-ink/40 focus:outline-none focus:border-ink/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-0 top-0 w-11 h-11 flex items-center justify-center text-ink/50 hover:text-ink"
              >
                ✕
              </button>
            )}
          </div>
          <div className="-mx-4 px-4 overflow-x-auto no-scrollbar" role="tablist" aria-label="Categories">
            <div className="flex gap-2 w-max pb-1">
              {[{ id: null as string | null, label: 'All' }, ...tabs].map((t) => (
                <button
                  key={t.id ?? 'all'}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => selectTab(t.id)}
                  data-testid="category-tab"
                  className={cn(
                    'px-3.5 h-9 text-xs font-medium rounded-full whitespace-nowrap border transition-colors',
                    tab === t.id ? 'bg-ink text-paper border-ink' : 'bg-white text-ink border-line hover:border-ink',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="max-w-7xl mx-auto px-4 md:px-6 pt-4 pb-12">
        <div className="flex items-baseline justify-between mb-3">
          <h1 className="font-heading text-ink text-3xl md:text-4xl">Shop</h1>
          <p className="text-xs text-muted" data-testid="result-count">
            {filtered.length} product{filtered.length === 1 ? '' : 's'}
          </p>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-16 space-y-4">
            <p className="text-ink/70" data-testid="search-none">
              {q ? `No product matches “${q}”.` : 'No products here yet.'}
            </p>
            {q && (
              <a
                href={waLink(whatsappNumber, `Hi Sim, do you have: ${q}?`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-[#1F7A4D] hover:bg-[#186640] text-white px-6 min-h-[48px] text-sm font-semibold"
                data-testid="search-ask-sim"
              >
                <WhatsAppIcon />
                Ask if we have it
              </a>
            )}
            <div>
              <button
                onClick={() => {
                  setTab(null)
                  setSearchQuery('')
                }}
                className="text-clay underline text-sm"
              >
                Show all products
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-6 md:gap-x-6" data-testid="product-grid">
            {filtered.map((product, i) => (
              <ProductCard key={product.id} product={product} onOpen={() => setSelectedProduct(product)} priority={i < 4} />
            ))}
          </div>
        )}
      </section>

      <ProductModal product={selectedProduct} isOpen={selectedProduct !== null} onClose={closeModal} />
    </main>
  )
}
