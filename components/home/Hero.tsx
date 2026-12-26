import Image from 'next/image'
import Link from 'next/link'

/** One photo the size of the screen, one line, one button. The next
 *  section peeks in below, so it is clear there is more. */
export default function Hero() {
  return (
    <section className="relative isolate flex min-h-[30rem] h-[calc(100svh-6rem)] items-end overflow-hidden bg-espresso" data-testid="hero">
      <Image src="/images/home/buns.jpg" alt="Golden buns dusted with flour" fill priority sizes="100vw" className="-z-20 object-cover object-[38%_50%] lg:object-[50%_60%]" />
      <div className="hero-scrim absolute inset-0 -z-10" aria-hidden="true" />
      <div className="w-full px-4 sm:px-6 pb-10 sm:pb-14 lg:pb-20">
        <div className="max-w-shop mx-auto text-canvas">
          <h1 className="font-heading text-[3.5rem] leading-[0.98] tracking-[-0.025em] sm:text-[5rem] lg:text-[6.5rem] max-w-[9ch] lg:max-w-none text-balance">Bake better at home.</h1>
          <p className="mt-4 text-[17px] lg:text-[19px]">Baking supplies in Sungai Ara, Penang</p>
          <Link
            href="/products"
            prefetch={false}
            className="on-photo mt-7 inline-flex h-[52px] items-center whitespace-nowrap rounded-full bg-canvas px-9 text-[16px] font-medium text-espresso transition-colors hover:bg-studio"
            data-testid="hero-order-now"
          >
            Shop
          </Link>
        </div>
      </div>
    </section>
  )
}
