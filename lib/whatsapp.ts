// Server-only: WhatsApp messages sent BY THE SHOP to a customer, through the
// Meta WhatsApp Cloud API. Never import this from a client component (it
// reads the access token from the environment).
//
//   WHATSAPP_MODE=mock       (default) messages are printed to the server log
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
export type TemplateKey = 'otp' | 'order_received' | 'payment_verified' | 'order_ready' | 'order_cancelled'

export interface TemplateDef {
  /** Template name in WhatsApp Manager. */
  name: string
  category: 'AUTHENTICATION' | 'UTILITY'
  /** What each {{n}} is, in order. */
  params: string[]
  /** The body to submit; {{n}} are the parameters. */
  body: string
}

export const TEMPLATES: Record<TemplateKey, TemplateDef> = {
  // Authentication templates use Meta's fixed wording; only the code varies.
  // Submit with "Add security recommendation", a 10-minute expiry and a
  // Copy code button (the button repeats the code as its parameter).
  otp: {
    name: 'sbh_verify_code',
    category: 'AUTHENTICATION',
    params: ['code'],
    body: '{{1}} is your verification code. For your security, do not share this code.',
  },
  order_received: {
    name: 'sbh_order_received',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'items', 'total (RM)', 'pickup slot', 'order link'],
    body:
      'Hi {{1}}, we have received your order {{2}}.\n\nItems: {{3}}\nTotal: RM {{4}}\nPickup: {{5}}\n\nPay with the DuitNow QR and upload your receipt on your order page: {{6}}\n\nSim Baking House',
  },
  payment_verified: {
    name: 'sbh_payment_verified',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'pickup slot', 'order link'],
    body: 'Hi {{1}}, your payment for order {{2}} is verified. We are preparing your order for pickup on {{3}}.\n\nOrder status: {{4}}\n\nSim Baking House',
  },
  order_ready: {
    name: 'sbh_order_ready',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'pickup slot', 'shop location link', 'pickup QR link'],
    body:
      'Hi {{1}}, your order {{2}} is ready for pickup.\n\nPickup: {{3}}\nShop location: {{4}}\n\nShow your pickup QR code at the counter: {{5}}\n\nSim Baking House',
  },
  order_cancelled: {
    name: 'sbh_order_cancelled',
    category: 'UTILITY',
    params: ['customer name', 'order code', 'reason', 'reorder link'],
    body: 'Hi {{1}}, your order {{2}} has been cancelled.\nReason: {{3}}\n\nYou can order the same items again here: {{4}}\n\nSim Baking House',
  },
}

export function whatsappMode(): WhatsAppMode {
  return process.env.WHATSAPP_MODE === 'cloud_api' ? 'cloud_api' : 'mock'
}

/**
 * Whether checkout insists on a verified WhatsApp number. Explicit
 * PHONE_VERIFICATION=required|off wins; otherwise it is required exactly
 * when real messages can be sent (cloud_api), so deploying before the Meta
 * account is approved never blocks checkout.
 */
export function phoneVerificationRequired(): boolean {
  const v = process.env.PHONE_VERIFICATION
  if (v === 'required') return true
  if (v === 'off') return false
  return whatsappMode() === 'cloud_api'
}

/** Mock mode only: hand the OTP back to the page so local testing works
 *  without a phone. Never in cloud_api mode. */
export function mockShowsCode(): boolean {
  return whatsappMode() === 'mock' && (process.env.NODE_ENV !== 'production' || process.env.WHATSAPP_MOCK_SHOW_CODE === 'true')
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
export async function sendTemplate(to: string, key: TemplateKey, rawParams: string[]): Promise<SendResult> {
  const params = rawParams.map((p) => cleanParam(p))
  const mode = whatsappMode()
  if (!/^60\d{8,10}$/.test(to)) return { ok: false, mode, error: 'invalid recipient' }

  if (mode === 'mock') {
    console.log(`[whatsapp:mock] to ${to} · ${TEMPLATES[key].name}\n${renderTemplate(key, params)}`)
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
