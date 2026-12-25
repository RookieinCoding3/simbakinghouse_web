import type { Metadata, Viewport } from 'next'
import { Instrument_Serif, Plus_Jakarta_Sans } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import { AuthProvider } from '@/lib/auth/AuthContext'
import { CartProvider } from '@/lib/cart/CartContext'
import CartDrawer from '@/components/cart/CartDrawer'
import AppCheckInit from '@/components/AppCheckInit'
import PWAInit from '@/components/PWAInit'
import { StorefrontSettingsProvider } from '@/components/storefront/StorefrontSettings'
import OpenOrderStrip from '@/components/storefront/OpenOrderStrip'
import MobileCartBar from '@/components/storefront/MobileCartBar'
import { fetchShopSettings } from '@/lib/firebase/settings'
import { fetchPromotions } from '@/lib/firebase/promotions'
import { PromotionsProvider } from '@/components/storefront/Promotions'
import { SITE_URL } from '@/lib/site'
import TestModeBanner, { testModeStyle } from '@/components/TestModeBanner'
import '../globals.css'

const instrumentSerif = Instrument_Serif({
  weight: '400',
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-heading',
  display: 'swap',
})

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: ['300', '400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Plain string, not a {default, template} object: a template would get
  // re-applied on top of each page's own already-complete title (set via
  // lib/seo.ts's pageMetadata()), producing "Page | Sim Baking House | Sim
  // Baking House Penang" — found live on /privacy and /terms. Every page
  // now owns its full, final title string instead.
  title: 'Sim Baking House | Baking Supplies in Bayan Lepas, Penang',
  description:
    'Baking supplies in Sungai Ara, Bayan Lepas: cake and kuih premixes, butter, cream, flour, sugar and yeast. Order online, pay by DuitNow QR, then collect.',
  applicationName: 'Sim Baking House',
  manifest: '/manifest.webmanifest',
  authors: [{ name: 'Sim Baking House', url: SITE_URL }],
  creator: 'Sim Baking House',
  publisher: 'Sim Baking House',
  formatDetection: {
    email: true,
    address: true,
    telephone: true,
  },
  alternates: {
    canonical: SITE_URL,
  },
  // Favicon/app icons come entirely from the App Router file conventions
  // (app/favicon.ico, app/icon.png, app/apple-icon.png) — Next detects
  // these automatically, emits the right <link> tags, and appends its own
  // content-hash query string to each (e.g. /icon.png?<hash>), which is
  // what actually busts a browser's old cached icon on every rebuild: a
  // stronger, self-maintaining version of a manual ?v=2 that updates
  // itself whenever the file changes instead of needing to be bumped by
  // hand. The web manifest is handled the same way via app/manifest.ts.
  //
  // TODO: add token when Search Console access is available
  // verification: { google: '' },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Sim Baking House',
  },
  // Share images: app/(site)/opengraph-image.tsx (and twitter-image.tsx),
  // product pages use the product photo. Per-page titles and descriptions
  // come from lib/seo.ts.
  openGraph: {
    type: 'website',
    locale: 'en_MY',
    siteName: 'Sim Baking House',
  },
  twitter: {
    card: 'summary_large_image',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  category: 'Shopping',
  classification: 'Baking Supplies Store',
}

export const viewport: Viewport = {
  themeColor: '#FBF9F5', // canvas: the browser bar blends into the page
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const [settings, promotions] = await Promise.all([fetchShopSettings(), fetchPromotions()])
  const storefront = {
    whatsappNumber: settings.whatsappNumber,
    openingHours: settings.openingHours,
    chilledNoticeEn: settings.chilledNoticeEn,
  }
  return (
    <html
      style={testModeStyle()}
      lang="en"
      className={`${instrumentSerif.variable} ${plusJakartaSans.variable}`}
    >
      <body className="antialiased bg-canvas text-espresso">
        <TestModeBanner />
        <AppCheckInit />
        <PWAInit />
          <StorefrontSettingsProvider value={storefront}>
            <PromotionsProvider promos={promotions.promos}>
            <AuthProvider>
              <CartProvider>
                <Header />
                <OpenOrderStrip />
                {children}
                <Footer />
                <MobileCartBar />
                <CartDrawer />
              </CartProvider>
            </AuthProvider>
            </PromotionsProvider>
          </StorefrontSettingsProvider>
        <Analytics />
      </body>
    </html>
  )
}
