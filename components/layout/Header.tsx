'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils/cn'
import SiteMenu from './SiteMenu'
import type { ShopNav } from '@/lib/storefront/nav'
import CartButton from '@/components/cart/CartButton'
import AccountButton from '@/components/auth/AccountButton'

const LINKS = [
  { label: 'Shop', href: '/products' },
  { label: 'Your orders', href: '/orders' },
  { label: 'Visit & pickup', href: '/visit' },
  { label: 'About', href: '/about' },
]

/** 56px, frosted porcelain; a hairline appears once the page scrolls.
 *  The menu (every page) on phones and iPads, four links on a wide screen;
 *  then search, account and the bag. */
export default function Header({ nav }: { nav: ShopNav }) {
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
        'sticky top-0 z-50 h-14 w-full px-4 sm:px-6 bg-canvas/85 backdrop-blur-md transition-[border-color] duration-300 border-b',
        scrolled ? 'border-hairline' : 'border-transparent',
      )}
    >
      <nav className="h-full max-w-shop mx-auto flex items-center justify-between gap-6" aria-label="Main">
        <div className="flex items-center shrink-0">
        <SiteMenu nav={nav} />
        <Link href="/" prefetch={false} className="shrink-0 -my-1 py-1" aria-label="Sim Baking House, home">
          <Image src="/brand/logo-lockup.png" alt="" width={86} height={30} priority className="h-[30px] w-auto" />
        </Link>
        </div>

        <ul className="hidden lg:flex items-center gap-7 text-[14px]">
          {LINKS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={false}
                className={cn('transition-colors', pathname === item.href ? 'text-espresso' : 'text-stone hover:text-espresso')}
                aria-current={pathname === item.href ? 'page' : undefined}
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
