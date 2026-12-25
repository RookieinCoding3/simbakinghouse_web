import Image from 'next/image'
import Link from 'next/link'
import type { Bake } from '@/lib/storefront/bakes'
import { formatSen } from '@/lib/money'
import { priceFrom, productAvailability } from '@/lib/productView'
import Rail from '@/components/storefront/Rail'

/** The shop's opening question, answered with photographs: search if you
 *  know what you want, or start from what you feel like baking. */
export default function Hero({ bakes, total }: { bakes: Bake[]; total: number }) {
  return (
    <section className="bg-cocoa text-canvas px-4 sm:px-6 pt-9 pb-10 sm:pt-16 sm:pb-16" data-testid="hero">
      <div className="max-w-shop mx-auto">
        <div className="md:flex md:items-end md:justify-between md:gap-12">
          <h1 className="font-heading text-display-lg sm:text-display-xl max-w-[12ch]">What are you baking?</h1>
          <div className="mt-5 md:mt-0 md:w-[22rem]">
            <form action="/products" role="search" className="relative">
              <label htmlFor="home-search" className="sr-only">
                Search products
              </label>
              <input
                id="home-search"
                name="search"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="Butter, bread flour, huat kuih"
                className="w-full h-12 rounded-md bg-canvas text-espresso text-base pl-4 pr-12 placeholder:text-stone outline-none focus:ring-2 focus:ring-butter"
                data-testid="home-search"
              />
              <button type="submit" aria-label="Search" className="absolute right-0 top-0 w-12 h-12 flex items-center justify-center text-espresso">
                <svg className="w-[18px] h-[18px]" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <circle cx="8.75" cy="8.75" r="5.75" />
                  <path d="M13 13l4.5 4.5" />
                </svg>
              </button>
            </form>
            <Link href="/products" prefetch={false} className="mt-1 inline-flex min-h-[44px] items-center text-[15px] text-canvas/85 underline decoration-canvas/40 underline-offset-4 hover:decoration-canvas" data-testid="hero-order-now">
              See all {total} products
            </Link>
          </div>
        </div>

        {bakes.length > 0 && (
          <div className="mt-5 sm:mt-10">
            <Rail label="Shop by bake" dark>
              {bakes.map((b, i) => {
                const inStock = b.main.filter((p) => productAvailability(p).sellable)
                const prices = inStock.map((p) => priceFrom(p)?.priceSen).filter((n): n is number => n !== undefined)
                return (
                  <li key={b.slug} className="snap-start shrink-0 w-[68vw] max-w-[290px] sm:w-[270px] lg:w-auto lg:max-w-none lg:flex-1 lg:min-w-[180px]">
                    <Link href={`/bake/${b.slug}`} prefetch={false} className="group block" data-testid="bake-card">
                      <span className="block relative aspect-[4/5] overflow-hidden rounded-md bg-espresso">
                        <Image src={b.cover} alt="" fill priority={i < 2} sizes="(max-width: 640px) 68vw, 290px" className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none" />
                      </span>
                      <span className="mt-3 block font-heading text-display-sm">{b.label}</span>
                      <span className="block text-[14px] text-canvas/75">
                        {inStock.length} {inStock.length === 1 ? 'kind' : 'kinds'}
                        {prices.length > 0 && `, from ${formatSen(Math.min(...prices))}`}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </Rail>
          </div>
        )}
      </div>
    </section>
  )
}
