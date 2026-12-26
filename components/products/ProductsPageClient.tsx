'use client'

import { useState, useCallback, useMemo, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { Product } from '@/types/product'
import { logSearchQuery, logCategoryFilter } from '@/lib/firebase/analytics'
import ProductCard from '@/components/products/ProductCard'
import { matchesSearch } from '@/lib/storefront/search'
import { COLLECTIONS, readCollections } from '@/lib/storefront/collections'
import { isBestSeller } from '@/lib/productView'
import { populatedCategories } from '@/lib/storefront/categories'
import { forDisplay } from '@/lib/storefront/picks'
import { productPath } from '@/lib/storefront/paths'
import { cn } from '@/lib/utils/cn'
import { AISLE, AISLE_ON, AISLE_OFF } from '@/components/products/aisleStyle'
import { useStorefrontSettings } from '@/components/storefront/StorefrontSettings'
import { askMissing, waLink } from '@/lib/storefront/ask'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'

const BEST = '__best'
/** Products shown per aisle before "See all". */
const PER_AISLE = 4
type Tab = { id: string; label: string }

/**
 * The shop: a sticky bar (instant search + aisle tabs) over a 2-column
 * phone grid. Products arrive already sorted (best sellers first, then
 * Sim's display order). Each card opens the product's own page.
 */
export default function ProductsPageClient({ initialProducts: products }: { initialProducts: Product[] }) {
  const [tab, setTab] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const { whatsappNumber } = useStorefrontSettings()
  const searchLogTimer = useRef<NodeJS.Timeout | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const router = useRouter()

  const categories = useMemo(() => populatedCategories(products), [products])
  const collections = useMemo(() => COLLECTIONS.filter((c) => products.some((p) => p.collections?.includes(c.id))), [products])
  const hasBest = useMemo(() => products.some(isBestSeller), [products])
  const tabs: Tab[] = useMemo(
    () => [
      ...categories.map((c) => ({ id: `cat:${c.name}`, label: c.label })),
      ...collections.map((c) => ({ id: `col:${c.id}`, label: c.title })),
    ],
    [collections, categories],
  )

  // ?search=, ?focus=search (the header's search icon), ?category=,
  // ?collection=, ?best=1, and ?product=<id> from older shared links,
  // which now go to the product's own page.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const q = params.get('search')
    if (q) setSearchQuery(q)
    const cat = params.get('category')
    if (cat && products.some((p) => p.category === cat)) setTab(`cat:${cat}`)
    const c = readCollections([params.get('collection')])[0]
    if (c) setTab(`col:${c}`)
    if (params.get('best') === '1' && hasBest) setTab(BEST)
    if (params.get('focus') === 'search') searchInput.current?.focus()
    const pid = params.get('product')
    const p = pid ? products.find((x) => x.id === pid) : undefined
    if (p) router.replace(productPath(p))
  }, [products, hasBest, router])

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
    else result = forDisplay(result)
    return result
  }, [products, tab, searchQuery])

  // Everything, laid out like the shop: aisle after aisle.
  const aisles = useMemo(() => {
    if (tab || searchQuery.trim()) return null
    const named = categories.map((c) => ({ id: c.slug, tab: `cat:${c.name}` as string | null, heading: c.heading, items: filtered.filter((p) => p.category === c.name) }))
    const known = new Set(categories.map((c) => c.name))
    const rest = filtered.filter((p) => !known.has(p.category))
    return rest.length ? [...named, { id: 'more', tab: null, heading: 'More', items: rest }] : named
  }, [tab, searchQuery, categories, filtered])

  const selectTab = useCallback((id: string | null) => {
    setTab(id)
    if (id?.startsWith('cat:')) logCategoryFilter(id.slice(4))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  const q = searchQuery.trim()

  return (
    <main className="min-h-svh px-4 sm:px-6">
      <div className="max-w-shop mx-auto lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
        {/* Phone: the search box stays in reach, the aisles wrap under it.
            Laptop: both sit in a column on the left. */}
        <div className="contents lg:block lg:sticky lg:top-14 lg:self-start lg:pt-8" data-testid="shop-toolbar">
          <div data-testid="shop-search" className="sticky top-14 z-30 -mx-4 bg-canvas/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <div className="relative">
            <label htmlFor="product-search" className="sr-only">
              Search products
            </label>
            <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-stone" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <circle cx="8.75" cy="8.75" r="5.75" />
              <path d="M13 13l4.5 4.5" />
            </svg>
            <input
              ref={searchInput}
              id="product-search"
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              data-testid="product-search"
              className="w-full h-11 rounded-md bg-studio pl-10 pr-11 text-base text-espresso placeholder:text-stone/80 outline-none focus:ring-2 focus:ring-caramel/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-0 top-0 w-11 h-11 flex items-center justify-center text-stone hover:text-espresso"
              >
                <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </button>
            )}
          </div>
          </div>
          <div role="tablist" aria-label="Aisles">
            <div className="flex flex-wrap gap-x-5 lg:mt-5 lg:flex-col lg:gap-x-0">
              {[{ id: null as string | null, label: 'All' }, ...tabs].map((t) => (
                <button
                  key={t.id ?? 'all'}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => selectTab(t.id)}
                  data-testid="category-tab"
                  className={cn(AISLE, tab === t.id ? AISLE_ON : AISLE_OFF)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

      <section className="pt-7 lg:pt-8 pb-20">
        <h1 className="sr-only">All products</h1>
        <p className={q ? 'mb-5 text-[13px] text-stone tabular-nums' : 'sr-only'} role="status" data-testid="result-count">
          {filtered.length} product{filtered.length === 1 ? '' : 's'}
        </p>

        {filtered.length === 0 ? (
          <div className="text-center py-16 space-y-5">
            <p className="text-stone" data-testid="search-none">
              {q ? `Nothing matches “${q}”.` : 'Nothing here yet.'}
            </p>
            {q && (
              <a
                href={waLink(whatsappNumber, askMissing(q))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 h-11 rounded-full bg-espresso text-canvas px-6 text-[15px]"
                data-testid="search-ask-sim"
              >
                <WhatsAppIcon className="w-4 h-4" />
                Ask if we have it
              </a>
            )}
            <div>
              <button
                onClick={() => {
                  setTab(null)
                  setSearchQuery('')
                }}
                className="text-[15px] text-espresso underline decoration-espresso/25 underline-offset-4"
              >
                Show all products
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-14" data-testid="product-grid">
            {(aisles ?? [{ id: 'list', tab: null, heading: '', items: filtered }]).map((a, n) => (
              <section key={a.id} aria-label={a.heading || undefined}>
                {a.heading && (
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <h2 className="font-heading text-espresso text-display-sm">{a.heading}</h2>
                    {a.tab && a.items.length > PER_AISLE && (
                      <button
                        type="button"
                        onClick={() => selectTab(a.tab)}
                        aria-label={`See all ${a.heading}`}
                        className="h-11 shrink-0 text-[14px] text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-espresso"
                        data-testid="aisle-see-all"
                      >
                        See all
                      </button>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6">
                  {(a.tab ? a.items.slice(0, PER_AISLE) : a.items).map((product, i) => (
                    <ProductCard key={product.id} product={product} priority={n === 0 && i < 2} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>
      </div>
    </main>
  )
}
