// The wording of every WhatsApp message (see lib/whatsapp.ts for sending).
// Pure text, no secrets: also used in the admin's browser for "Send it
// yourself" links.

export type TemplateKey = 'otp' | 'order_confirmed' | 'payment_verified' | 'order_ready' | 'order_cancelled'

export interface TemplateDef {
  /** Template name in WhatsApp Manager. */
  name: string
  category: 'AUTHENTICATION' | 'UTILITY'
  /** What each {{n}} is, in order. */
  params: string[]
  /** The body to submit; {{n}} are the parameters. */
  body: string
  /** A dynamic URL button: Meta allows one variable, at the very END of
   *  the URL, so the template URL is `${urlBase}{{1}}`. */
  button?: { text: string; urlBase: string; param: string }
  /** Review samples sent to Meta with the template (one per {{n}}, then the
   *  button's). Never real customer data. */
  samples: string[]
}

/** Verification codes expire after this (also the template's expiry). */
export const OTP_TTL_MINUTES = 5

export const TEMPLATES: Record<TemplateKey, TemplateDef> = {
  // Authentication templates use Meta's fixed wording; only the code varies.
  // Submitted with the security recommendation, a 5-minute expiry
  // (OTP_TTL_MINUTES) and a Copy code button that repeats the code.
  otp: {
    name: 'otp_verification',
    category: 'AUTHENTICATION',
    params: ['code'],
    body: '{{1}} is your verification code. For your security, do not share this code.',
    samples: ['123456'],
  },
  order_confirmed: {
    name: 'order_confirmed',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'items', 'total (RM)', 'pickup slot', 'order link'],
    body:
      'Hi {{1}}, we have received your order {{2}}.\n\nItems: {{3}}\nTotal: RM {{4}}\nPickup: {{5}}\n\nPay with the DuitNow QR and upload your receipt on your order page: {{6}}\n\nSim Baking House',
    samples: ['Mei Ling', 'SBH-0042', '2 x Bread flour (1 kg), 1 x Butter', '25.90', 'Wed, 23 Dec 2026 · 7:00 – 7:30 AM', 'https://www.simbakinghouse.com.my/order/SBH-0042?t=abc'],
  },
  payment_verified: {
    name: 'payment_verified',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'pickup slot', 'order link'],
    body: 'Hi {{1}}, your payment for order {{2}} is verified. We are preparing your order for pickup on {{3}}.\n\nOrder status: {{4}}\n\nSim Baking House',
    samples: ['Mei Ling', 'SBH-0042', 'Wed, 23 Dec 2026 · 7:00 – 7:30 AM', 'https://www.simbakinghouse.com.my/order/SBH-0042?t=abc'],
  },
  order_ready: {
    name: 'order_ready',
    category: 'UTILITY',
    // No shop-location link: Meta classed the version with one as not
    // purely transactional (INCORRECT_CATEGORY). The order page has the map.
    params: ['customer name', 'order code', 'pickup slot', 'pickup QR link'],
    body: 'Hi {{1}}, your order {{2}} is ready for pickup.\n\nPickup time: {{3}}\n\nShow the pickup QR code on your order page at the counter: {{4}}\n\nSim Baking House',
    samples: ['Mei Ling', 'SBH-0042', 'Wed, 23 Dec 2026 · 7:00 – 7:30 AM', 'https://www.simbakinghouse.com.my/order/SBH-0042?t=abc#pickup-qr'],
  },
  order_cancelled: {
    name: 'order_cancelled',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'reason'],
    body: 'Hi {{1}}, your order {{2}} has been cancelled.\nReason: {{3}}\n\nTap the button below to order the same items again.\n\nSim Baking House',
    // {{1}} = "SBH-0042.<order token>" (app/(site)/reorder/page.tsx).
    button: { text: 'Reorder these items', urlBase: 'https://www.simbakinghouse.com.my/reorder?orderId=', param: 'order code + token' },
    samples: ['Mei Ling', 'SBH-0042', 'Butter is out of stock today', 'SBH-0042.abcDEF123'],
  },
}

/** Template parameters may not contain new lines, tabs or 4+ spaces in a
 *  row, and are kept short so the whole message stays under Meta's limit. */
export function cleanParam(text: string, max = 300): string {
  const one = text.replace(/[\r\n\t]+/g, ' · ').replace(/ {2,}/g, ' ').trim()
  return (one.length > max ? `${one.slice(0, max - 1)}…` : one) || '-'
}

export function renderTemplate(key: TemplateKey, params: string[]): string {
  return TEMPLATES[key].body.replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] ?? '')
}
