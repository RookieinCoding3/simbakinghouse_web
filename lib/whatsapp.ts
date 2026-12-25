// Server-only: WhatsApp messages sent BY THE SHOP to a customer, through
// YCloud (an official Meta Business Solution Provider, API v2). Never import
// this from a client component (it reads the API key from the environment).
//
//   WHATSAPP_MODE=mock    (default) messages are printed to the server log
//                         — never on Vercel Production, where a mock "send"
//                         fails, so checkout fails closed (no code, no order)
//   WHATSAPP_MODE=ycloud  sent with YCLOUD_API_KEY from YCLOUD_FROM_NUMBER
//
// Every message is a pre-approved template (store-initiated messages must
// be). The wording below is the template body submitted to Meta through
// YCloud (scripts/ycloud-templates.ts), word for word — see
// WHATSAPP_SETUP.md. Keep it transactional: any promotional wording gets a
// template classed (and billed) as MARKETING instead of UTILITY. Meta also
// rejects a body that starts or ends with a {{variable}} (hence the closing
// "Sim Baking House").

export type WhatsAppMode = 'mock' | 'ycloud'
export { TEMPLATES, OTP_TTL_MINUTES, cleanParam, renderTemplate, type TemplateKey, type TemplateDef } from './whatsappTemplates'
import { TEMPLATES, cleanParam, renderTemplate, type TemplateKey } from './whatsappTemplates'

export function whatsappMode(): WhatsAppMode {
  return process.env.WHATSAPP_MODE === 'ycloud' ? 'ycloud' : 'mock'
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
 * other value: the live site fails closed. Delete it from Vercel once
 * YCloud sending works (WHATSAPP_MODE=ycloud).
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
 * local): PHONE_VERIFICATION=required|off, else required with ycloud.
 */
export function phoneVerificationRequired(): boolean {
  if (isLiveSite() && !prodMockAllowed()) return true
  const v = process.env.PHONE_VERIFICATION
  if (v === 'required') return true
  if (v === 'off') return false
  return whatsappMode() === 'ycloud'
}

/** Mock mode only: hand the OTP back to the page so testing works without
 *  a phone. Never on the live site, except in ALLOW_PROD_MOCK test mode. */
export function mockShowsCode(): boolean {
  if (whatsappMode() !== 'mock') return false
  if (prodMockAllowed()) return true // test mode on the live site: no WhatsApp, so show the code
  return !isLiveSite() && (process.env.NODE_ENV !== 'production' || process.env.WHATSAPP_MOCK_SHOW_CODE === 'true')
}

export interface SendResult {
  ok: boolean
  mode: WhatsAppMode
  messageId?: string
  error?: string
}

const SEND_TIMEOUT_MS = 8000
export const YCLOUD_API = 'https://api.ycloud.com/v2'

/** The template's `components` for a send (Meta's format, which YCloud passes on). */
export function templateComponents(key: TemplateKey, params: string[], buttonParam?: string): Record<string, unknown>[] {
  const def = TEMPLATES[key]
  const components: Record<string, unknown>[] = [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }]
  if (def.category === 'AUTHENTICATION') {
    // The Copy code button carries the code as its URL parameter.
    components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: params[0] }] })
  } else if (def.button && buttonParam) {
    components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: buttonParam }] })
  }
  return components
}

interface YCloudMessage {
  id?: string
  status?: string
  errorCode?: string
  errorMessage?: string
  error?: { code?: string; message?: string; whatsappApiError?: { code?: string | number; message?: string } }
}

function ycloudError(json: YCloudMessage, httpStatus: number): string {
  const meta = json.error?.whatsappApiError
  if (meta) return `${meta.code ?? ''}: ${meta.message ?? json.error?.message ?? 'send failed'}`
  if (json.error) return `${json.error.code ?? httpStatus}: ${json.error.message ?? 'send failed'}`
  return `${json.errorCode ?? httpStatus}: ${json.errorMessage ?? 'send failed'}`
}

/**
 * Sends one template message. Never throws: a failed send is returned (and
 * logged) so the caller can record it — a WhatsApp outage must never undo
 * or block an order change.
 *
 * The checkout code goes through YCloud's synchronous sendDirectly (the
 * customer is waiting, and a refusal must show at once); order updates go
 * through the queued POST /whatsapp/messages, where `accepted` means YCloud
 * took the message — a later delivery failure shows in the YCloud console.
 */
export async function sendTemplate(to: string, key: TemplateKey, rawParams: string[], rawButtonParam?: string): Promise<SendResult> {
  const params = rawParams.map((p) => cleanParam(p))
  const buttonParam = rawButtonParam === undefined ? undefined : rawButtonParam.replace(/[^A-Za-z0-9._~-]/g, '').slice(0, 200)
  const mode = whatsappMode()
  if (!/^60\d{8,10}$/.test(to)) return { ok: false, mode, error: 'invalid recipient' }
  const def = TEMPLATES[key]

  if (mode === 'mock') {
    if (isLiveSite() && !prodMockAllowed()) {
      // Fail closed: the live site never pretends a message was sent.
      console.error('[whatsapp] WHATSAPP_MODE is not ycloud on the live site: nothing can be sent (checkout codes included)')
      return { ok: false, mode, error: 'not configured' }
    }
    const button = def.button && buttonParam !== undefined ? `\n[${def.button.text}] ${def.button.urlBase}${buttonParam}` : ''
    console.log(`[whatsapp:mock] to ${to} · ${def.name}\n${renderTemplate(key, params)}${button}`)
    return { ok: true, mode, messageId: `mock-${Date.now()}` }
  }

  const apiKey = process.env.YCLOUD_API_KEY
  const from = process.env.YCLOUD_FROM_NUMBER?.replace(/[^\d+]/g, '')
  if (!apiKey || !from || !/^\+\d{8,15}$/.test(from)) {
    console.error('[whatsapp] WHATSAPP_MODE=ycloud but YCLOUD_API_KEY / YCLOUD_FROM_NUMBER (+60…) are not set')
    return { ok: false, mode, error: 'not configured' }
  }
  const path = def.category === 'AUTHENTICATION' ? '/whatsapp/messages/sendDirectly' : '/whatsapp/messages'

  try {
    const res = await fetch(`${YCLOUD_API}${path}`, {
      method: 'POST',
      headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: `+${to}`,
        type: 'template',
        template: {
          name: def.name,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en', policy: 'deterministic' },
          components: templateComponents(key, params, buttonParam),
        },
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    })
    const json = (await res.json().catch(() => ({}))) as YCloudMessage
    if (!res.ok || json.status === 'failed') {
      const error = ycloudError(json, res.status)
      console.error(`[whatsapp] ${def.name} to …${to.slice(-4)} failed: ${error}`)
      return { ok: false, mode, error: error.slice(0, 200) }
    }
    return { ok: true, mode, messageId: json.id }
  } catch (e) {
    const error = e instanceof Error ? e.message : 'network error'
    console.error(`[whatsapp] ${def.name} to …${to.slice(-4)} failed: ${error}`)
    return { ok: false, mode, error: error.slice(0, 200) }
  }
}
