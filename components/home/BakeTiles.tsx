import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils/cn'
import type { Bake } from '@/lib/storefront/bakes'

/** "What are you baking?": one large photo and two smaller ones, like a
 *  magazine page. Any other bakes are plain links underneath. */
export default function BakeTiles({ bakes }: { bakes: Bake[] }) {
  if (bakes.length < 3) return null
  const rest = bakes.slice(3)
  return (
    <section className="px-4 sm:px-6 pt-14 lg:pt-28" aria-labelledby="bakes-title" data-testid="bake-tiles">
      <div className="max-w-shop mx-auto">
        <h2 id="bakes-title" className="font-heading text-espresso text-display-lg lg:text-[3.5rem]">
          What are you baking?
        </h2>
        <ul className="mt-7 lg:mt-10 grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-6 lg:grid-cols-12 lg:grid-rows-2 lg:gap-y-8 lg:h-[50rem]">
          {bakes.slice(0, 3).map((b, i) => (
            <li key={b.slug} className={cn('min-h-0', i === 0 ? 'col-span-2 lg:col-span-7 lg:row-span-2' : 'lg:col-span-5')}>
              <Link href={`/bake/${b.slug}`} prefetch={false} className="group flex h-full flex-col">
                <span className={cn('relative block w-full overflow-hidden rounded-md bg-studio lg:aspect-auto lg:min-h-0 lg:flex-1', i === 0 ? 'aspect-square sm:aspect-[4/3]' : 'aspect-[4/5]')}>
                  <Image src={b.cover} alt="" fill sizes={i === 0 ? '(max-width: 1024px) 94vw, 730px' : '(max-width: 1024px) 46vw, 515px'} className="object-cover" />
                </span>
                <span className="mt-3 font-heading text-display-sm lg:text-display-md text-espresso underline decoration-transparent decoration-1 underline-offset-[6px] transition-colors group-hover:decoration-espresso">{b.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        {rest.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-x-7 border-t border-hairline pt-3 text-[16px]">
            {rest.map((b) => (
              <li key={b.slug}>
                <Link href={`/bake/${b.slug}`} prefetch={false} className="inline-flex min-h-[44px] items-center text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-espresso">
                  {b.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
