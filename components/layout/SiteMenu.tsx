'use client'

import { useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useStorefrontSettings, waLink } from '@/components/storefront/StorefrontSettings'
import type { ShopNav } from '@/lib/storefront/nav'

/** The menu: every way into the shop on one sheet. A native <dialog>, so
 *  the keyboard, Escape and focus behave without extra code. */
export default function SiteMenu({ nav }: { nav: ShopNav }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const { whatsappNumber } = useStorefrontSettings()
  useEffect(() => ref.current?.close(), [pathname])

  const close = () => ref.current?.close()
  const row = 'flex min-h-[48px] items-center gap-4 text-espresso hover:text-caramel transition-colors'
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} aria-label="Menu" aria-haspopup="dialog" className="lg:hidden w-11 h-11 -ml-3 flex items-center justify-center text-espresso" data-testid="menu-button">
        <svg className="w-[21px] h-[21px]" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M2.5 6.5h15M2.5 13.5h15" />
        </svg>
      </button>
      <dialog
        ref={ref}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="site-menu m-0 h-dvh max-h-none w-[88vw] max-w-[400px] bg-canvas text-espresso overflow-y-auto overscroll-contain"
        data-testid="site-menu"
      >
        <div className="px-5 pb-10">
          <div className="sticky top-0 z-10 -mx-5 px-5 h-14 flex items-center justify-between bg-canvas">
            <Image src="/brand/logo-lockup.png" alt="Sim Baking House" width={86} height={30} className="h-[30px] w-auto" />
            <button type="button" onClick={close} aria-label="Close menu" className="w-11 h-11 -mr-3 flex items-center justify-center">
              <svg className="w-5 h-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" />
              </svg>
            </button>
          </div>

          <Link href="/products" prefetch={false} onClick={close} className="mt-3 flex h-[52px] items-center justify-center rounded-md bg-espresso text-canvas text-[16px] font-medium">
            Shop all {nav.total} products
          </Link>

          {nav.bakes.length > 0 && (
            <>
              <h2 className="mt-8 mb-2 font-heading text-display-sm">What are you baking?</h2>
              <ul>
                {nav.bakes.map((b) => (
                  <li key={b.href}>
                    <Link href={b.href} prefetch={false} onClick={close} className={`${row} py-1 text-[17px]`}>
                      <span className="relative w-12 h-12 shrink-0 overflow-hidden rounded-md bg-studio">
                        <Image src={b.cover} alt="" fill sizes="48px" className="object-cover" />
                      </span>
                      {b.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2 className="mt-8 mb-1 font-heading text-display-sm">Aisles</h2>
          <ul className="divide-y divide-hairline">
            {nav.aisles.map((a) => (
              <li key={a.href}>
                <Link href={a.href} prefetch={false} onClick={close} className={`${row} justify-between text-[17px]`}>
                  {a.label}
                  <span className="text-[14px] text-stone tabular-nums">{a.count}</span>
                </Link>
              </li>
            ))}
          </ul>

          <ul className="mt-8 text-[16px]">
            <li>
              <Link href="/orders" prefetch={false} onClick={close} className={row}>
                Your orders
              </Link>
            </li>
            <li>
              <Link href="/visit" prefetch={false} onClick={close} className={row}>
                Visit &amp; pickup
              </Link>
            </li>
            <li>
              <Link href="/about" prefetch={false} onClick={close} className={row}>
                About Sim Baking House
              </Link>
            </li>
            <li>
              <a href={waLink(whatsappNumber, 'Hi Sim, I have a question.')} target="_blank" rel="noopener noreferrer" className={row}>
                Ask on WhatsApp
              </a>
            </li>
          </ul>
        </div>
      </dialog>
    </>
  )
}
