import Link from 'next/link'
import OpenNowBadge from '@/components/storefront/OpenNowBadge'

/** What the shop is, when it's open, and one way in: Order now. */
export default function HeroSection({ opensAt, closesAt }: { opensAt: string; closesAt: string }) {
  return (
    <section id="hero" className="w-full border-b border-line bg-sand/60" data-testid="hero">
      <div className="max-w-[1400px] mx-auto px-5 sm:px-10 lg:px-12 py-8 sm:py-12 lg:py-16">
        <div className="max-w-2xl space-y-4">
          <p className="text-[11px] uppercase tracking-[0.22em] font-semibold text-clay">Baking supplies · Bayan Lepas, Penang</p>
          <h1 className="font-heading text-[2.4rem] leading-[1.05] sm:text-5xl lg:text-6xl text-ink">Order your baking supplies, collect at the shop.</h1>
          <p className="text-base text-ink/75">Flour, premix, butter, tools. Pay by DuitNow QR online, pick up at a time that suits you.</p>
          <OpenNowBadge opensAt={opensAt} closesAt={closesAt} />
          <div className="flex gap-3 pt-1">
            <Link
              href="/products"
              className="flex-[3] sm:flex-none inline-flex items-center justify-center whitespace-nowrap bg-ink hover:bg-clay text-paper px-8 min-h-[52px] text-sm font-semibold uppercase tracking-[0.12em]"
              data-testid="hero-order-now"
            >
              Order now
            </Link>
            <a
              href="#best-sellers"
              className="flex-[2] sm:flex-none inline-flex items-center justify-center whitespace-nowrap border border-ink text-ink hover:bg-paper px-4 min-h-[52px] text-xs font-semibold uppercase tracking-[0.1em]"
            >
              Popular ↓
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
