import { testModeBannerOn } from '@/lib/whatsapp'

/** The CSS variable sticky headers offset themselves by (0 when off). */
export function testModeStyle(): Record<string, string> {
  return testModeBannerOn() ? { '--test-banner-h': '28px' } : {}
}

/**
 * Sticky reminder that ALLOW_PROD_MOCK is on in production (pre-launch
 * testing): WhatsApp messages and verification codes are not really sent.
 * Disappears once the variable is removed from Vercel and the site is
 * redeployed.
 */
export default function TestModeBanner() {
  if (!testModeBannerOn()) return null
  return (
    <div
      role="status"
      className="sticky top-0 z-[100] h-7 flex items-center justify-center bg-[#FEC84B] text-[#7A2E0E] text-[11px] font-semibold uppercase tracking-[0.14em] border-b border-[#F79009]/40"
      data-testid="test-mode-banner"
    >
      TEST MODE — WhatsApp notifications disabled
    </div>
  )
}
