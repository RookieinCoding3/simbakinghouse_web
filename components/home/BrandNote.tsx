import Link from 'next/link'

/** The closing band: where the shop is, how pickup works, three ways on. */
export default function BrandNote({ opensAt, closesAt, whatsappNumber }: { opensAt: string; closesAt: string; whatsappNumber: string }) {
  return (
    <section className="px-4 sm:px-6 py-16 sm:py-24 bg-studio" aria-labelledby="brand-note-title" data-testid="how-to-order">
      <div className="max-w-xl mx-auto text-center">
        <h2 id="brand-note-title" className="font-heading text-espresso text-display-md sm:text-display-lg">
          Order online, collect in Sungai Ara.
        </h2>
        <p className="mt-4 text-[16px] leading-relaxed text-stone">
          Pay by DuitNow QR, then collect at a time you choose.{' '}
          <span data-testid="hours-badge">
            Open daily, {opensAt} to {closesAt}.
          </span>
        </p>
        <ul className="mt-8 flex flex-col sm:flex-row sm:justify-center gap-3 sm:gap-8 text-[15px]">
          <li>
            <Link href="/visit" prefetch={false} className="text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-caramel">
              Visit &amp; pickup info
            </Link>
          </li>
          <li>
            <Link href="/products" prefetch={false} className="text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-caramel">
              All products
            </Link>
          </li>
          <li>
            <a
              href={`https://wa.me/${whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-caramel"
            >
              Message on WhatsApp
            </a>
          </li>
        </ul>
      </div>
    </section>
  )
}
