import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  path: '/about',
  title: 'Our Journey | Sim Baking House, Penang',
  description: 'The story of Sim Baking House, a baking supplies shop in Sungai Ara, Bayan Lepas since 2017: how it started and what we stock for home bakers in Penang.',
})

const LINK = 'inline-flex min-h-[44px] items-center text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-espresso'

export default function AboutPage() {
  return (
    <main className="px-4 sm:px-6 pt-10 pb-20 sm:pt-16">
      <div className="max-w-shop mx-auto md:grid md:grid-cols-2 md:gap-14 md:items-center">
        <div className="relative aspect-[4/3] md:aspect-[4/5] md:order-2 overflow-hidden rounded-md bg-studio">
          <Image src="/images/gallery/fresh-bake-1.jpg" alt="" fill priority sizes="(max-width: 768px) 94vw, 548px" className="object-cover" />
        </div>
        <div className="pt-8 md:pt-0">
          <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl text-balance">Every baker deserves good flour.</h1>
          <div className="mt-5 max-w-[46ch] space-y-4 text-[17px] leading-relaxed text-stone">
            <p>Sim&apos;s first loaf came out flat and dense. The flour she needed was hard to find in Penang.</p>
            <p>So she opened a shop for it. Today we stock the same bread flour and starter she bakes with at home.</p>
            <p>Stuck on a recipe? Ask Sim.</p>
          </div>
          <div className="mt-6 flex flex-wrap gap-x-7 text-[15px]">
            <Link href="/products" className={LINK}>
              Shop
            </Link>
            <Link href="/visit" className={LINK}>
              Find the shop
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
