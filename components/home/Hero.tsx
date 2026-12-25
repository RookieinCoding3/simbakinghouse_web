import Image from 'next/image'

/** Quiet on purpose: one headline, one line, one search box, one photo. */
export default function Hero() {
  return (
    <section className="px-4 sm:px-6" data-testid="hero">
      <div className="max-w-shop mx-auto pt-8 sm:pt-12 md:grid md:grid-cols-2 md:gap-14 md:items-center">
        <div className="pb-8 md:pb-0">
          <h1 className="font-heading text-espresso text-display-xl lg:text-[4.25rem] lg:leading-[1]">Bake better at home.</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-stone max-w-[34ch]">Premixes, butter, flour and sugar from our shop in Sungai Ara, Penang.</p>
          <form action="/products" role="search" className="relative mt-7 max-w-md">
            <label htmlFor="home-search" className="sr-only">
              Search products
            </label>
            <input
              id="home-search"
              name="search"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Search products"
              className="w-full h-12 rounded-md border border-espresso/20 bg-transparent text-espresso text-base pl-4 pr-12 placeholder:text-stone outline-none focus:border-espresso"
              data-testid="home-search"
            />
            <button type="submit" aria-label="Search" className="absolute right-0 top-0 w-12 h-12 flex items-center justify-center text-espresso">
              <svg className="w-[18px] h-[18px]" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <circle cx="8.75" cy="8.75" r="5.75" />
                <path d="M13 13l4.5 4.5" />
              </svg>
            </button>
          </form>
        </div>
        <div className="relative aspect-[2/1] md:aspect-[5/4] overflow-hidden rounded-md bg-studio">
          <Image src="/images/bakes/dough.jpg" alt="" fill priority sizes="(max-width: 768px) 94vw, 548px" className="object-cover object-[50%_42%]" />
        </div>
      </div>
    </section>
  )
}
