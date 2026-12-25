import Link from 'next/link'

const STEPS = [
  ['Order here', 'Choose what you need and a pickup time.'],
  ['Pay by DuitNow QR', 'Once Sim confirms everything is in stock.'],
  ['Collect', 'Show your QR code at the counter.'],
]

/** The closing note: how ordering works, where the shop is, three ways on. */
export default function BrandNote({ opensAt, closesAt, whatsappNumber }: { opensAt: string; closesAt: string; whatsappNumber: string }) {
  const link = 'inline-flex min-h-[44px] items-center text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-espresso'
  return (
    <section className="px-4 sm:px-6" aria-labelledby="brand-note-title" data-testid="how-to-order">
      <div className="max-w-shop mx-auto border-t border-hairline py-14 sm:py-20">
        <h2 id="brand-note-title" className="font-heading text-espresso text-display-md">
          Order online, collect in Sungai Ara
        </h2>
        <ol className="mt-7 grid gap-6 md:grid-cols-3 md:gap-10">
          {STEPS.map(([title, text]) => (
            <li key={title}>
              <h3 className="text-[16px] font-medium text-espresso">{title}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-stone">{text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap items-center gap-x-7 text-[15px]">
          <p className="w-full sm:w-auto text-stone" data-testid="hours-badge">
            Open daily, {opensAt} to {closesAt}.
          </p>
          <Link href="/visit" prefetch={false} className={link}>
            Find the shop
          </Link>
          <Link href="/products" prefetch={false} className={link}>
            All products
          </Link>
          <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer" className={link}>
            Ask on WhatsApp
          </a>
        </div>
      </div>
    </section>
  )
}
