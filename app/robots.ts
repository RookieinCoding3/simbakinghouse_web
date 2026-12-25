import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

// Public shop pages are open; private and transactional ones are not:
// admin, APIs, checkout, customers' order pages and accounts.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/checkout', '/order/', '/orders', '/reorder', '/account'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
