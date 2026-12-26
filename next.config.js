/** @type {import('next').NextConfig} */

// Enforced. Checked against the live pages and the Google sign-in window
// with no violations (25 Dec 2026); anything blocked is still POSTed to
// /api/csp-report. A new outside service must be added here first.
//
// script-src/style-src include 'unsafe-inline' as a deliberate trade-off:
// Next.js injects inline hydration scripts on every page, and the fully
// "correct" nonce-based CSP requires per-request dynamic rendering, which
// would break the ISR caching on /products. This app renders no
// user-supplied HTML anywhere (search input is only ever used for string
// matching, never injected as markup), so the XSS surface 'unsafe-inline'
// actually gives up is low. Revisit if that ever changes.
// Test builds talk to the local Firebase emulators over http.
const emulators = [process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST, process.env.NEXT_PUBLIC_AUTH_EMULATOR_HOST, process.env.NEXT_PUBLIC_STORAGE_EMULATOR_HOST].filter(Boolean).map((h) => ` http://${h}`).join('')
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'sim-baking-house.firebaseapp.com'

const cspDirectives = [
  "default-src 'self'",
  // apis.google.com: Google Identity's gapi.js, loaded by firebase/auth's
  // GoogleAuthProvider popup flow. va.vercel-scripts.com: @vercel/analytics.
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline'",
  // google.com/images/cleardot.gif: Firestore's own "am I online?" check.
  // firebasestorage.googleapis.com: product photos and the admin's QR
  // preview. blob:/data:: the admin's receipt view and generated pickup QRs.
  `img-src 'self' data: blob: https://firebasestorage.googleapis.com https://www.google.com/images/cleardot.gif${emulators}`,
  "font-src 'self'",
  // identitytoolkit/securetoken: Firebase Auth's own REST calls (email,
  // Google, token refresh). www.googleapis.com: Google Identity's gapi
  // config/loader requests that accompany the popup flow.
  `connect-src 'self' https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://firebasestorage.googleapis.com https://www.google.com/images/cleardot.gif${emulators}`,
  // sim-baking-house.firebaseapp.com: Firebase Auth's own hidden iframe,
  // used to persist sign-in state across the popup flow.
  `frame-src https://www.google.com https://${authDomain}${emulators}`,
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(emulators ? [] : ['upgrade-insecure-requests']),
  'report-uri /api/csp-report',
].join('; ')

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  // (`next dev` needs eval for hot reload: report-only there.)
  { key: process.env.NODE_ENV === 'development' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy', value: cspDirectives },
]

// The admin's Scan Order QR uses the device camera: allowed on /admin
// pages only (same-origin), still off everywhere customers go.
const adminPermissions = { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' }

const nextConfig = {
  // Test builds (scripts/test-env.sh) bake in emulator-pointing NEXT_PUBLIC_*
  // values at build time, so they go to their own directory — a test build
  // must never be what a plain `next start` serves.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Which Vercel environment built this (lib/firebase/envGuard.ts): lets
  // the browser refuse the production Firebase project on a Preview.
  env: { NEXT_PUBLIC_DEPLOY_ENV: process.env.VERCEL_ENV || '' },
  // firebase-admin (and its deps: @grpc/grpc-js, google-auth-library,
  // protobufjs, etc.) uses dynamic requires and optional native bindings
  // that break when Next tries to bundle them into each route's
  // serverless function. This tells Next to leave it as a normal
  // node_modules require instead — required for every route that imports
  // lib/firebase/admin.ts to work when actually deployed (not reproduced
  // by `next dev` or even a local `next build`, only by the deployed
  // serverless packaging itself).
  serverExternalPackages: ['firebase-admin'],
  images: {
    domains: ['firebasestorage.googleapis.com'],
    formats: ['image/avif', 'image/webp'],
    // Default is 60s, so Vercel's image optimizer re-serves (and the
    // browser re-validates) the exact same resized variant every minute —
    // 31 days matches Next's own documented example for production. A
    // photo replaced in Storage mid-window stays stale for up to that
    // long; worth knowing, not worth losing this cache over.
    minimumCacheTTL: 2678400,
    // Trimmed from Next's default 8 device widths (640–3840): nothing on
    // this site ever renders past the 1400px max-width container, so
    // 1920/2048/3840 were variants nothing would ever request — fewer
    // possible widths means a better cache-hit rate on the ones that are.
    // 2560 is for the home page's full-width photo on a sharp laptop.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2560],
  },
  // Generate unique build ID to bust browser cache
  generateBuildId: async () => {
    return `build-${Date.now()}`
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      // public/ files (images, the hero video, icons, fonts) have no
      // content hash in their URL, unlike _next/static/* which Next
      // already serves as max-age=31536000, immutable by itself — without
      // this, Vercel's default for a plain public/ file is max-age=0,
      // meaning every single load revalidates. These filenames only
      // change via a new deploy (and in practice almost never do), so a
      // year-long immutable cache is safe; if one of these assets'
      // *content* ever needs to change, rename the file rather than
      // overwrite it in place, so the new URL isn't still-cached.
      // Belt and braces with the admin layout's <meta robots>: this also
      // covers non-HTML responses under /admin (manifest, icons).
      {
        source: '/admin/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, adminPermissions],
      },
      {
        source: '/admin',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, adminPermissions],
      },
      {
        source: '/:all*(svg|jpg|jpeg|png|gif|webp|avif|ico|mp4|webm|woff|woff2|ttf|otf)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },
  // One canonical host: www. Matches SITE_URL in lib/site.ts and every
  // canonical/og:url tag — without this, the apex domain serves duplicate
  // content under a second host, splitting SEO signal between the two.
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'simbakinghouse.com.my' }],
        destination: 'https://www.simbakinghouse.com.my/:path*',
        permanent: true,
      },
      // The shop info page moved; keep old links and rankings (308).
      { source: '/location', destination: '/visit', permanent: true },
    ]
  },
}

module.exports = nextConfig
