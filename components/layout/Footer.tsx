import Link from 'next/link'
import { NO_REFUNDS_TEXT } from '@/lib/site'

const LINKS = [
  { label: 'Shop', href: '/products' },
  { label: 'Your orders', href: '/orders' },
  { label: 'Visit & pickup', href: '/visit' },
  { label: 'About', href: '/about' },
  { label: 'Terms of Sale', href: '/terms' },
  { label: 'Privacy', href: '/privacy' },
]

export default function Footer() {
  return (
    <footer className="border-t border-hairline px-4 sm:px-6">
      <div className="max-w-shop mx-auto py-10 space-y-6 text-[13px] text-stone">
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} prefetch={false} className="hover:text-espresso transition-colors">
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <a href="https://www.instagram.com/sim_baking_house/" target="_blank" rel="noopener noreferrer" className="hover:text-espresso transition-colors">
              Instagram
            </a>
          </li>
          <li>
            <a href="https://www.facebook.com/p/Sim-Baking-House-100057442848182/" target="_blank" rel="noopener noreferrer" className="hover:text-espresso transition-colors">
              Facebook
            </a>
          </li>
        </ul>
        <div className="space-y-1">
          <p data-testid="footer-no-refunds">{NO_REFUNDS_TEXT}</p>
          <p>
            © {new Date().getFullYear()} Sim Baking House. Tingkat Sungai Ara 1, 11900 Bayan Lepas, Pulau Pinang.
          </p>
        </div>
      </div>
    </footer>
  )
}
