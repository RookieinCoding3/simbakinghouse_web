import Link from 'next/link'

const STEPS = [
  ['Order here', 'Choose what you need and a pickup time.'],
  ['Pay by DuitNow QR', 'Once Sim confirms everything is in stock.'],
  ['Collect', 'Show your QR code at the counter.'],
]

/** The closing band: how ordering works, where the shop is, three ways on. */
export default function BrandNote({ opensAt, closesAt, whatsappNumber }: { opensAt: string; closesAt: string; whatsappNumber: string }) {
  const link = 'inline-flex min-h-[44px] items-center underline decoration-canvas/40 underline-offset-4 hover:decoration-canvas'
  return (
    <section className="px-4 sm:px-6 py-14 sm:py-20 bg-pandan text-canvas" aria-labelledby="brand-note-title" data-testid="how-to-order">
      <div className="max-w-shop mx-auto md:grid md:grid-cols-2 md:gap-16">
        <div>
          <h2 id="brand-note-title" className="font-heading text-display-md sm:text-display-lg max-w-[14ch]">
            Order online, collect in Sungai Ara
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-canvas/85" data-testid="hours-badge">
            Open daily, {opensAt} to {closesAt}.
          </p>
          <ul className="mt-4 text-[15px]">
            <li>
              <Link href="/visit" prefetch={false} className={link}>
                Find the shop
              </Link>
            </li>
            <li>
              <Link href="/products" prefetch={false} className={link}>
                All products
              </Link>
            </li>
            <li>
              <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer" className={link}>
                Ask on WhatsApp
              </a>
            </li>
          </ul>
        </div>
        <ol className="mt-8 md:mt-0">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-5 py-4 border-t border-canvas/20">
              <span className="font-heading text-display-sm w-6 shrink-0" aria-hidden="true">
                {i + 1}
              </span>
              <span>
                <span className="block text-[17px] font-medium">{title}</span>
                <span className="block text-[15px] text-canvas/85">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
