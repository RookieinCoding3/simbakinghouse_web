import Link from 'next/link'
import Image from 'next/image'

/** Any wrong link, and products, categories and bakes that are gone. */
export default function NotFound() {
  return (
    <main className="px-4 sm:px-6 pt-10 pb-20 sm:pt-16" data-testid="not-found">
      <div className="mx-auto max-w-shop md:grid md:min-h-[62svh] md:grid-cols-12 md:items-center md:gap-6">
        <div className="md:col-span-6">
          <h1 className="font-heading text-espresso text-display-lg sm:text-display-xl text-balance">We can&apos;t find this page.</h1>
          <p className="mt-5 max-w-[36ch] text-[17px] leading-relaxed text-stone">The link may be old, or we may no longer sell this product.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/products" className="inline-flex h-12 items-center whitespace-nowrap rounded-full bg-espresso px-6 text-[15px] text-canvas hover:bg-caramel transition-colors">
              Go to the shop
            </Link>
            <Link href="/orders" className="inline-flex h-12 items-center whitespace-nowrap rounded-full border border-espresso/20 px-6 text-[15px] text-espresso hover:border-espresso transition-colors">
              Find my order
            </Link>
          </div>
        </div>
        <div className="relative mt-10 aspect-[4/3] overflow-hidden rounded-md bg-studio md:col-span-5 md:col-start-8 md:mt-0 md:aspect-[4/5]">
          <Image src="/images/bakes/dough.jpg" alt="" fill sizes="(max-width: 768px) 94vw, 460px" className="object-cover object-[50%_35%]" />
        </div>
      </div>
    </main>
  )
}
