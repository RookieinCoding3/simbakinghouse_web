'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils/cn'
import CartButton from '@/components/cart/CartButton'
import AccountButton from '@/components/auth/AccountButton'

// Desktop only; on phones the same places are in the closing band and the
// footer, so the header stays to the logo and three icons.
const NAV_ITEMS = [
  { label: 'Shop', path: '/products' },
  { label: 'Visit & pickup', path: '/visit' },
  { label: 'About', path: '/about' },
]

/** 56px, frosted porcelain; a hairline appears once the page scrolls.
 *  Search, account (sign-in, your orders, and Sim's way into the admin)
 *  and the bag. */
export default function Header() {
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cn(
        'sticky top-[var(--test-banner-h,0px)] z-50 h-14 w-full bg-canvas/85 backdrop-blur-md transition-[border-color] duration-300 border-b',
        scrolled ? 'border-hairline' : 'border-transparent',
      )}
    >
      <nav className="h-full max-w-shop mx-auto px-4 sm:px-6 flex items-center justify-between gap-6" aria-label="Main">
        <Link href="/" prefetch={false} className="shrink-0 -my-1 py-1" aria-label="Sim Baking House, home">
          <Image src="/brand/logo-lockup.png" alt="" width={86} height={30} priority className="h-[30px] w-auto" />
        </Link>

        <ul className="hidden md:flex items-center gap-8 text-[14px]">
          {NAV_ITEMS.map((item) => (
            <li key={item.path}>
              <Link
                href={item.path}
                prefetch={false}
                className={cn('transition-colors', pathname === item.path ? 'text-espresso' : 'text-stone hover:text-espresso')}
                aria-current={pathname === item.path ? 'page' : undefined}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center -mr-2">
          <Link
            href="/products?focus=search"
            prefetch={false}
            className="w-11 h-11 flex items-center justify-center text-espresso hover:text-caramel transition-colors"
            aria-label="Search products"
            data-testid="header-search"
          >
            <svg className="w-[19px] h-[19px]" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <circle cx="8.75" cy="8.75" r="5.75" />
              <path d="M13 13l4.5 4.5" />
            </svg>
          </Link>
          <AccountButton />
          <CartButton />
        </div>
      </nav>
    </header>
  )
}
