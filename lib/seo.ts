import type { Metadata } from 'next'
import { absoluteUrl } from '@/lib/site'

// Next.js replaces (not merges) `openGraph`/`twitter` when a page defines its
// own, so per-page metadata is built here to keep the canonical and og:url in
// step and always derived from SITE_URL. Titles stay within 60 characters
// and descriptions within 145–155 (scripts/unit/seo.test.ts checks).

interface PageMetadataInput {
  path: string
  title?: string
  description?: string
  /** Share image; default: the brand share card. */
  image?: { url: string; width?: number; height?: number; alt: string }
  type?: 'website' | 'article'
}

/** The brand share card (brand/og.png, itself a saved render of
 *  app/(site)/opengraph-image.tsx, with the home page's photo beside it),
 *  for every page without a photo of its own. */
export const DEFAULT_SHARE_IMAGE = { url: '/brand/share.jpg', width: 1200, height: 630, alt: 'Sim Baking House, baking supplies in Sungai Ara, Bayan Lepas, Penang' }

export function pageMetadata({ path, title, description, image = DEFAULT_SHARE_IMAGE, type = 'website' }: PageMetadataInput): Metadata {
  const url = absoluteUrl(path)
  return {
    ...(title && { title }),
    ...(description && { description }),
    alternates: { canonical: url },
    openGraph: {
      type,
      locale: 'en_MY',
      siteName: 'Sim Baking House',
      url,
      ...(title && { title }),
      ...(description && { description }),
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      ...(title && { title }),
      ...(description && { description }),
      images: [image.url],
    },
  }
}

/** Fixed pages' search copy, in one place. */
export const PAGE_SEO = {
  home: {
    title: 'Sim Baking House | Baking Supplies in Bayan Lepas, Penang',
    description:
      'Baking supplies in Sungai Ara, Bayan Lepas: cake and kuih premixes, butter, cream, flour, sugar and yeast. Order online, pay by DuitNow QR, then collect.',
  },
  products: {
    title: 'Shop Baking Supplies Online, Penang | Sim Baking House',
    description:
      'All our baking supplies in one place: premixes, Anchor butter and cream, flour, sugar and baking additives. Order online, collect in Bayan Lepas, Penang.',
  },
  visit: {
    title: 'Visit & Pickup: Baking Shop in Sungai Ara | Sim Baking House',
    description:
      'Find Sim Baking House in Sungai Ara, Bayan Lepas: opening hours, directions and how pickup works. Order online, then collect at a time you choose.',
  },
} as const
