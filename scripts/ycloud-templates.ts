// Submits the five WhatsApp templates in lib/whatsapp.ts to Meta through
// YCloud, or reports their review status. The API key comes from the
// environment or .env.local and is never printed.
//
//   npx tsx scripts/ycloud-templates.ts submit   create missing ones; resubmit
//                                                rejected ones with the current text
//   npx tsx scripts/ycloud-templates.ts status   show each one's review status
//
// Needs YCLOUD_API_KEY and YCLOUD_WABA_ID (env or .env.local).
// WHATSAPP_TEMPLATE_LANG defaults to en.
import { readFileSync } from 'fs'
import { TEMPLATES, OTP_TTL_MINUTES, YCLOUD_API, type TemplateKey } from '../lib/whatsapp'

function fromEnvFile(name: string): string | undefined {
  try {
    const line = readFileSync('.env.local', 'utf8').split('\n').find((l) => l.startsWith(`${name}=`))
    return line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') || undefined
  } catch {
    return undefined
  }
}
const setting = (name: string) => process.env[name] || fromEnvFile(name)

const apiKey = setting('YCLOUD_API_KEY')
const wabaId = setting('YCLOUD_WABA_ID')
const language = setting('WHATSAPP_TEMPLATE_LANG') || 'en'
const action = process.argv[2]
if (!apiKey || !wabaId || (action !== 'submit' && action !== 'status')) {
  console.error('Usage: npx tsx scripts/ycloud-templates.ts submit|status  (needs YCLOUD_API_KEY and YCLOUD_WABA_ID)')
  process.exit(2)
}
const headers = { 'X-API-Key': apiKey, 'Content-Type': 'application/json' }

/** One template's category and components (YCloud passes Meta's format on). */
function templateContent(key: TemplateKey): Record<string, unknown> {
  const t = TEMPLATES[key]
  if (t.category === 'AUTHENTICATION') {
    // Meta's fixed wording: "<code> is your verification code." + the
    // security line, the expiry footer and a Copy code button.
    return {
      category: 'AUTHENTICATION',
      messageSendTtlSeconds: OTP_TTL_MINUTES * 60,
      components: [
        { type: 'BODY', add_security_recommendation: true },
        { type: 'FOOTER', code_expiration_minutes: OTP_TTL_MINUTES },
        { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }] },
      ],
    }
  }
  const components: Record<string, unknown>[] = [{ type: 'BODY', text: t.body, example: { body_text: [t.samples.slice(0, t.params.length)] } }]
  if (t.button) {
    components.push({
      type: 'BUTTONS',
      buttons: [{ type: 'URL', text: t.button.text, url: `${t.button.urlBase}{{1}}`, example: [`${t.button.urlBase}${t.samples[t.params.length]}`] }],
    })
  }
  return { category: 'UTILITY', components }
}

interface TemplateReply {
  status?: string
  reason?: string
  category?: string
  error?: { code?: string; message?: string; whatsappApiError?: { code?: string | number; message?: string; error_user_msg?: string } }
}

function errorText(json: TemplateReply, http: number): string {
  const e = json.error
  const meta = e?.whatsappApiError
  return [`HTTP ${http}`, e?.code, e?.message, meta && `Meta ${meta.code ?? ''}: ${meta.error_user_msg || meta.message || ''}`].filter(Boolean).join(' · ')
}

async function call(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown): Promise<{ http: number; json: TemplateReply }> {
  const res = await fetch(`${YCLOUD_API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) })
  return { http: res.status, json: (await res.json().catch(() => ({}))) as TemplateReply }
}

async function main() {
  let failed = 0
  for (const key of Object.keys(TEMPLATES) as TemplateKey[]) {
    const name = TEMPLATES[key].name
    const path = `/whatsapp/templates/${wabaId}/${name}/${language}`
    let { http, json } = await call('GET', path)
    let note = ''
    if (action === 'submit' && http === 404) {
      ;({ http, json } = await call('POST', '/whatsapp/templates', { wabaId, name, language, ...templateContent(key) }))
      note = 'submitted'
    } else if (action === 'submit' && json.status === 'REJECTED') {
      // Editing replaces the whole template and sends it back to review.
      const reason = json.reason
      ;({ http, json } = await call('PATCH', path, { components: templateContent(key).components }))
      note = `resubmitted after ${reason ?? 'rejection'}`
    }
    if (http >= 200 && http < 300) {
      const reason = json.reason && json.reason !== 'NONE' ? ` · reason: ${json.reason}` : ''
      console.log(`${name.padEnd(18)} ${String(json.status ?? '?').padEnd(9)} ${json.category ?? ''}${reason}${note ? ` (${note})` : ''}`)
    } else {
      failed++
      console.log(`${name.padEnd(18)} ERROR     ${errorText(json, http)}${note ? ` (${note})` : ''}`)
    }
  }
  process.exit(failed ? 1 : 0)
}
main()
