// Server-only: WhatsApp messages sent BY THE SHOP to a customer, through the
// Meta WhatsApp Cloud API. Never import this from a client component (it
// reads the access token from the environment).
//
//   WHATSAPP_MODE=mock       (default) messages are printed to the server log
//                            — never on Vercel Production, where a mock "send"
//                            fails, so checkout fails closed (no code, no order)
//   WHATSAPP_MODE=cloud_api  sent with WHATSAPP_ACCESS_TOKEN from
//                            WHATSAPP_PHONE_NUMBER_ID (WhatsApp Cloud API)
//
// Every message is a pre-approved template (store-initiated messages must
// be). The wording below is the template body to submit in WhatsApp
// Manager, word for word — see WHATSAPP_SETUP.md. Keep it transactional:
// any promotional wording gets a template classed (and billed) as
// MARKETING instead of UTILITY. Meta also rejects a body that starts or
// ends with a {{variable}} (hence the closing "Sim Baking House").

export type WhatsAppMode = 'mock' | 'cloud_api'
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
}

/** Verification codes expire after this (also the template's expiry). */
export const OTP_TTL_MINUTES = 5

export const TEMPLATES: Record<TemplateKey, TemplateDef> = {
  // Authentication templates use Meta's fixed wording; only the code varies.
  // Submit with "Add security recommendation", a 10-minute expiry and a
  // Copy code button (the button repeats the code as its parameter).
  otp: {
    name: 'otp_verification',
    category: 'AUTHENTICATION',
    params: ['code'],
    body: '{{1}} is your verification code. For your security, do not share this code.',
  },
  order_confirmed: {
    name: 'order_confirmed',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'items', 'total (RM)', 'pickup slot', 'order link'],
    body:
      'Hi {{1}}, we have received your order {{2}}.\n\nItems: {{3}}\nTotal: RM {{4}}\nPickup: {{5}}\n\nPay with the DuitNow QR and upload your receipt on your order page: {{6}}\n\nSim Baking House',
  },
  payment_verified: {
    name: 'payment_verified',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'pickup slot', 'order link'],
    body: 'Hi {{1}}, your payment for order {{2}} is verified. We are preparing your order for pickup on {{3}}.\n\nOrder status: {{4}}\n\nSim Baking House',
  },
  order_ready: {
    name: 'order_ready',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'pickup slot', 'shop location link', 'pickup QR link'],
    body:
      'Hi {{1}}, your order {{2}} is ready for pickup.\n\nPickup: {{3}}\nShop location: {{4}}\n\nShow your pickup QR code at the counter: {{5}}\n\nSim Baking House',
  },
  order_cancelled: {
    name: 'order_cancelled',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'reason'],
    body: 'Hi {{1}}, your order {{2}} has been cancelled.\nReason: {{3}}\n\nTap the button below to order the same items again.\n\nSim Baking House',
    // {{1}} = "SBH-0042.<order token>" (app/(site)/reorder/page.tsx).
    button: { text: 'Reorder these items', urlBase: 'https://www.simbakinghouse.com.my/reorder?orderId=', param: 'order code + token' },
  },
}

export function whatsappMode(): WhatsAppMode {
  return process.env.WHATSAPP_MODE === 'cloud_api' ? 'cloud_api' : 'mock'
}

/** The live site (Vercel Production). */
export function isLiveSite(): boolean {
  return process.env.VERCEL_ENV === 'production'
}

/**
 * TEMPORARY pre-launch testing switch: ALLOW_PROD_MOCK=true (exactly) on
 * Vercel Production lets mock WhatsApp work there — messages are only
 * logged and the code check follows PHONE_VERIFICATION like on a preview —
 * and puts a "TEST MODE" banner on the shop and the admin. Unset or any
 * other value: the live site fails closed. Delete it from Vercel once the
 * Meta Cloud API is connected.
 */
export function prodMockAllowed(): boolean {
  return isLiveSite() && process.env.ALLOW_PROD_MOCK === 'true'
}

/** Show the TEST MODE banner (the override is on, on the live site). */
export function testModeBannerOn(): boolean {
  return prodMockAllowed()
}

/**
 * Whether checkout insists on a verified WhatsApp number. On the live site:
 * always, whatever PHONE_VERIFICATION says — and since mock sending fails
 * there (see sendTemplate), a missing or wrong WhatsApp setup blocks
 * checkout instead of quietly skipping the check. Elsewhere (previews,
 * local): PHONE_VERIFICATION=required|off, else required with cloud_api.
 */
export function phoneVerificationRequired(): boolean {
  if (isLiveSite() && !prodMockAllowed()) return true
  const v = process.env.PHONE_VERIFICATION
  if (v === 'required') return true
  if (v === 'off') return false
  return whatsappMode() === 'cloud_api'
}

/** Mock mode only: hand the OTP back to the page so testing works without
 *  a phone. Never on the live site, except in ALLOW_PROD_MOCK test mode. */
export function mockShowsCode(): boolean {
  if (whatsappMode() !== 'mock') return false
  if (prodMockAllowed()) return true // test mode on the live site: no WhatsApp, so show the code
  return !isLiveSite() && (process.env.NODE_ENV !== 'production' || process.env.WHATSAPP_MOCK_SHOW_CODE === 'true')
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

export interface SendResult {
  ok: boolean
  mode: WhatsAppMode
  messageId?: string
  error?: string
}

const SEND_TIMEOUT_MS = 8000

/**
 * Sends one template message. Never throws: a failed send is returned (and
 * logged) so the caller can record it — a WhatsApp outage must never undo
 * or block an order change.
 */
export async function sendTemplate(to: string, key: TemplateKey, rawParams: string[], rawButtonParam?: string): Promise<SendResult> {
  const params = rawParams.map((p) => cleanParam(p))
  const buttonParam = rawButtonParam === undefined ? undefined : rawButtonParam.replace(/[^A-Za-z0-9._~-]/g, '').slice(0, 200)
  const mode = whatsappMode()
  if (!/^60\d{8,10}$/.test(to)) return { ok: false, mode, error: 'invalid recipient' }

  if (mode === 'mock') {
    if (isLiveSite() && !prodMockAllowed()) {
      // Fail closed: the live site never pretends a message was sent.
      console.error('[whatsapp] WHATSAPP_MODE is not cloud_api on the live site: nothing can be sent (checkout codes included)')
      return { ok: false, mode, error: 'not configured' }
    }
    const def = TEMPLATES[key]
    const button = def.button && buttonParam !== undefined ? `\n[${def.button.text}] ${def.button.urlBase}${buttonParam}` : ''
    console.log(`[whatsapp:mock] to ${to} · ${def.name}\n${renderTemplate(key, params)}${button}`)
    return { ok: true, mode, messageId: `mock-${Date.now()}` }
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !phoneNumberId) {
    console.error('[whatsapp] WHATSAPP_MODE=cloud_api but WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID are not set')
    return { ok: false, mode, error: 'not configured' }
  }
  const version = process.env.WHATSAPP_API_VERSION || 'v23.0'
  const def = TEMPLATES[key]
  const components: Record<string, unknown>[] = [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }]
  if (def.category === 'AUTHENTICATION') {
    // The Copy code button carries the code as its URL parameter.
    components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: params[0] }] })
  } else if (def.button && buttonParam) {
    components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: buttonParam }] })
  }

  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: { name: def.name, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' }, components },
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    })
    const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } }
    if (!res.ok) {
      const error = `${json.error?.code ?? res.status}: ${json.error?.message ?? 'send failed'}`
      console.error(`[whatsapp] ${def.name} to …${to.slice(-4)} failed: ${error}`)
      return { ok: false, mode, error: error.slice(0, 200) }
    }
    return { ok: true, mode, messageId: json.messages?.[0]?.id }
  } catch (e) {
    const error = e instanceof Error ? e.message : 'network error'
    console.error(`[whatsapp] ${def.name} to …${to.slice(-4)} failed: ${error}`)
    return { ok: false, mode, error: error.slice(0, 200) }
  }
}
