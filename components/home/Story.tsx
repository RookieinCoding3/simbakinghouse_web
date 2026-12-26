import Image from 'next/image'
import Link from 'next/link'

/** Who is behind the shop: a photo to the screen's edge, two short lines. */
export default function Story() {
  return (
    <section className="mt-20 lg:mt-32 bg-studio lg:grid lg:grid-cols-2" aria-labelledby="story-title" data-testid="story">
      <div className="relative aspect-[4/5] sm:aspect-[3/2] lg:aspect-auto lg:min-h-[44rem]">
        <Image src="/images/home/loaf.jpg" alt="" fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover object-[50%_45%]" />
      </div>
      <div className="flex flex-col justify-center px-4 py-14 sm:px-6 lg:px-20 lg:py-24">
        <h2 id="story-title" className="font-heading text-espresso text-display-lg lg:text-[3.5rem] max-w-[12ch] text-balance">
          Every baker deserves good flour.
        </h2>
        <p className="mt-5 max-w-[34ch] text-[17px] leading-relaxed text-stone lg:text-[19px]">Sim couldn&apos;t find it in Penang. So she opened a shop.</p>
        <p className="mt-4">
          <Link href="/about" prefetch={false} className="inline-flex min-h-[44px] items-center text-[16px] text-espresso underline decoration-espresso/25 underline-offset-4 hover:decoration-espresso">
            Sim&apos;s story
          </Link>
        </p>
      </div>
    </section>
  )
}
