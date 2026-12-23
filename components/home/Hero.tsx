/** One headline, one line, one way in. Type-led on purpose: the first
 *  real photographs are the Signature Picks right below. */
export default function Hero() {
  return (
    <section className="px-4 sm:px-6 pt-14 pb-12 sm:pt-24 sm:pb-20 text-center" data-testid="hero">
      <div className="max-w-xl mx-auto">
        <h1 className="font-heading text-espresso text-display-xl sm:text-[4.5rem] sm:leading-[1] sm:tracking-[-0.03em]">Bake better at home.</h1>
        <p className="mt-5 text-[17px] leading-relaxed text-stone max-w-[34ch] mx-auto">
          Cake and kuih premixes, butter, flour and sugar from our shop in Sungai Ara, Penang.
        </p>
        <a
          href="#signature-picks"
          className="mt-8 inline-flex h-12 items-center rounded-full bg-espresso px-7 text-[15px] font-medium text-canvas hover:bg-caramel transition-colors"
          data-testid="hero-order-now"
        >
          Explore essentials
        </a>
      </div>
    </section>
  )
}
