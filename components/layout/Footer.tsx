import Link from 'next/link'
import { CONTACT_MAILTO_URL, NO_REFUNDS_TEXT } from '@/lib/site'
import { fetchShopSettings } from '@/lib/firebase/settings'

export default async function Footer() {
  const currentYear = new Date().getFullYear()
  const { openingHours, whatsappNumber } = await fetchShopSettings()
  const whatsappUrl = `https://wa.me/${whatsappNumber}`

  return (
    <footer id="find-us" className="border-t border-line">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-12 py-16">
        {/* text-muted (#665F58) is 5.93:1 on this background — the previous
            #7A736C was 4.41:1, just under the 4.5:1 WCAG AA minimum, for
            every line of text in this footer, not only the one link an
            earlier audit happened to sample. */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 text-xs text-muted leading-relaxed">
          <div>
            <p className="text-ink uppercase tracking-widest font-semibold mb-3">Sim Baking House</p>
            <Link href="/location" prefetch={false} className="hover:text-ink transition-colors">
              Bayan Lepas, Penang, Malaysia
            </Link>
            <p className="mt-1">Est. 2017</p>
          </div>

          <div>
            <p className="text-ink uppercase tracking-widest font-semibold mb-3">Operating Hours</p>
            <p>{openingHours}</p>
            <p className="mt-1">Order online, pay by DuitNow QR, collect at the shop.</p>
          </div>

          <div>
            <p className="text-ink uppercase tracking-widest font-semibold mb-3">Direct Contact</p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-ink underline underline-offset-4 hover:text-clay"
            >
              Chat on WhatsApp &rarr;
            </a>
            <a href={CONTACT_MAILTO_URL} className="block mt-2 hover:text-ink transition-colors">
              Email us
            </a>
            <div className="mt-3 flex gap-4">
              <a
                href="https://www.instagram.com/sim_baking_house/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-ink transition-colors"
              >
                Instagram
              </a>
              <a
                href="https://www.facebook.com/p/Sim-Baking-House-100057442848182/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-ink transition-colors"
              >
                Facebook
              </a>
            </div>
          </div>

          <div className="md:text-right">
            <p className="text-ink font-medium mb-3" data-testid="footer-no-refunds">
              {NO_REFUNDS_TEXT}
            </p>
            <p>&copy; {currentYear} Sim Baking House</p>
            <p className="mt-1">All rights reserved.</p>
            <Link href="/privacy" prefetch={false} className="block mt-2 hover:text-ink transition-colors">
              Privacy Notice
            </Link>
            <Link href="/terms" prefetch={false} className="block mt-1 hover:text-ink transition-colors">
              Terms of Sale
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
