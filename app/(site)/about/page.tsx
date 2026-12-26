import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import ShopMap from '@/components/storefront/ShopMap'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { pageMetadata } from '@/lib/seo'
import { SHOP_MAPS_URL } from '@/lib/site'

export const metadata: Metadata = pageMetadata({
  path: '/about',
  title: 'Our Journey | Sim Baking House, Penang',
  description: 'The story of Sim Baking House, a baking supplies shop in Sungai Ara, Bayan Lepas since 2017: how it started and what we stock for home bakers in Penang.',
})

export const revalidate = 300

export default async function AboutPage() {
  const settings = await fetchShopSettings()
  return (
    <main className="px-4 sm:px-6 pt-10 pb-20 sm:pt-16 lg:pb-28">
      <div className="mx-auto max-w-shop">
        <header className="lg:grid lg:grid-cols-12 lg:items-end lg:gap-6">
          <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl text-balance lg:col-span-8">Every baker deserves good flour.</h1>
          <address className="mt-5 not-italic text-[15px] leading-relaxed text-stone lg:col-span-4 lg:mt-0">
            Tingkat Sungai Ara 1, Bayan Lepas
            <br />
            Daily, {settings.shopOpensAt} to {settings.shopClosesAt}
          </address>
        </header>

        {/* Stock photos for now. Real ones to come: shop front here, Sim beside her story, then shelves and hands baking. */}
        <div className="relative mt-8 aspect-[4/5] max-h-[78svh] w-full overflow-hidden rounded-md bg-studio sm:aspect-[16/9] lg:mt-12">
          <Image src="/images/gallery/fresh-bake-1.jpg" alt="A round sourdough loaf dusted with flour" fill priority sizes="(max-width: 1200px) 94vw, 1152px" className="object-cover object-[62%_50%] sm:object-center" />
        </div>

        <section className="mt-14 md:grid md:grid-cols-12 md:items-center md:gap-6 lg:mt-24" aria-label="Sim's story">
          <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-studio md:col-span-5">
            <Image src="/images/bakes/dough.jpg" alt="Balls of dough on a floured table" fill sizes="(max-width: 768px) 94vw, 460px" className="object-cover" />
          </div>
          <div className="mt-7 md:col-span-6 md:col-start-7 md:mt-0">
            <div className="max-w-[34ch] space-y-5 font-heading text-[22px] leading-snug text-espresso lg:text-[28px]">
              <p>Sim&apos;s first loaf came out flat and dense. The flour she needed was hard to find in Penang.</p>
              <p>So she opened a shop for it.</p>
            </div>
            <p className="mt-6 max-w-[42ch] text-[17px] leading-relaxed text-stone">Today we stock the same bread flour and starter she bakes with at home. Stuck on a recipe? Ask Sim.</p>
          </div>
        </section>

        <section className="mt-14 lg:mt-24" aria-label="Find the shop">
          <ShopMap className="h-[20rem] lg:h-[28rem]" />
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/products" className="inline-flex h-12 items-center whitespace-nowrap rounded-full bg-espresso px-6 text-[15px] text-canvas hover:bg-caramel transition-colors">
              Shop
            </Link>
            <a href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center whitespace-nowrap rounded-full border border-espresso/20 px-6 text-[15px] text-espresso hover:border-espresso transition-colors">
              Get directions
            </a>
          </div>
        </section>
      </div>
    </main>
  )
}
