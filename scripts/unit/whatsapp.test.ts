// WhatsApp templates (lib/whatsapp.ts) and the order messages built from
// them (lib/server/orderNotifications.ts): shapes Meta accepts, and the
// requests sent to YCloud.
import { TEMPLATES, OTP_TTL_MINUTES, cleanParam, renderTemplate, phoneVerificationRequired, mockShowsCode, sendTemplate, testModeBannerOn, type TemplateKey } from '../../lib/whatsapp'
import { orderMessageParams, reorderButtonParam } from '../../lib/server/orderNotifications'
import { test, eq, ok, done } from './harness'

test('every template: {{1}}..{{n}} in order, matching its parameter list; not at the start or end', () => {
  for (const [key, t] of Object.entries(TEMPLATES)) {
    const nums = [...t.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]))
    eq(nums, t.params.map((_, i) => i + 1), `${key} variables`)
    if (t.category === 'UTILITY') {
      ok(!/^\s*\{\{/.test(t.body) && !/\}\}\s*$/.test(t.body), `${key} starts or ends with a variable`)
      ok(!/sale|discount|promo|offer|free/i.test(t.body), `${key} reads as marketing`)
    }
  }
  eq(TEMPLATES.otp.category, 'AUTHENTICATION')
  eq(OTP_TTL_MINUTES, 5)
  eq(Object.values(TEMPLATES).map((t) => t.name), ['otp_verification', 'order_confirmed', 'payment_verified', 'order_ready', 'order_cancelled'])
  // Meta: a URL button's one variable goes at the very end of the URL.
  eq(TEMPLATES.order_cancelled.button?.urlBase, 'https://www.simbakinghouse.com.my/reorder?orderId=')
  // One review sample per variable (+ the button's), none of them empty.
  for (const [key, t] of Object.entries(TEMPLATES)) {
    eq(t.samples.length, t.params.length + (t.button ? 1 : 0), `${key} samples`)
    ok(t.samples.every((x) => x.trim() && cleanParam(x) === x), `${key} sample needs cleaning`)
  }
})

test('parameters: no new lines, tabs or long runs of spaces; never empty', () => {
  eq(cleanParam('2 x Flour\n1 x Butter\t '), '2 x Flour · 1 x Butter ·')
  eq(cleanParam('a     b'), 'a b')
  eq(cleanParam(''), '-')
  ok(cleanParam('x'.repeat(500)).length <= 300, 'too long')
})

const order = {
  orderId: 'SBH-0042', customerName: 'Mei Ling', accessToken: 'tok123',
  items: [{ name: 'Bread flour', qty: 2, sellUnitLabel: '1 kg' }, { name: 'Butter', qty: 1 }],
  estimatedTotal: 25.9, confirmedTotal: null,
  pickupSlot: { date: '2026-12-23', start: '07:00', end: '07:30' }, cancelReason: 'Out of butter',
}

test('order messages: links carry the order token; the cancel button reorders; ready links the pickup QR', () => {
  const base = 'https://www.simbakinghouse.com.my'
  const received = orderMessageParams('order_confirmed', order, base)
  eq(received[2], '2 x Bread flour (1 kg), 1 x Butter')
  eq(received[3], '25.90')
  eq(received[4], 'Wed, 23 Dec 2026 · 7:00 – 7:30 AM')
  eq(received[5], `${base}/order/SBH-0042?t=tok123`)
  eq(orderMessageParams('order_ready', order, base), ['Mei Ling', 'SBH-0042', 'Wed, 23 Dec 2026 · 7:00 – 7:30 AM', `${base}/order/SBH-0042?t=tok123#pickup-qr`])
  eq(orderMessageParams('order_cancelled', order, base).length, 3)
  eq(reorderButtonParam(order), 'SBH-0042.tok123')
  eq(reorderButtonParam({ orderId: 'SBH-0001' }), 'SBH-0001')
  const text = renderTemplate('order_cancelled' as TemplateKey, orderMessageParams('order_cancelled', order, base))
  ok(text.includes('Reason: Out of butter'), text)
})

test('live site fails closed: code always required, mock never "sends" or shows a code', async () => {
  const saved = { ...process.env }
  try {
    Object.assign(process.env, { VERCEL_ENV: 'production', PHONE_VERIFICATION: 'off', WHATSAPP_MODE: '', WHATSAPP_MOCK_SHOW_CODE: 'true', ALLOW_PROD_MOCK: '' })
    eq(phoneVerificationRequired(), true)
    eq(testModeBannerOn(), false)
    eq(mockShowsCode(), false)
    const r = await sendTemplate('60123456789', 'otp', ['123456'])
    eq([r.ok, r.error], [false, 'not configured'])
    Object.assign(process.env, { WHATSAPP_MODE: 'ycloud', YCLOUD_API_KEY: '', YCLOUD_FROM_NUMBER: '+60128664836' })
    eq((await sendTemplate('60123456789', 'otp', ['123456'])).ok, false)
    Object.assign(process.env, { VERCEL_ENV: 'preview', WHATSAPP_MODE: 'mock', PHONE_VERIFICATION: '' })
    eq(phoneVerificationRequired(), false)
    eq((await sendTemplate('60123456789', 'otp', ['123456'])).ok, true)
    eq(testModeBannerOn(), false) // previews never show it
  } finally {
    process.env = saved
  }
})

test('ALLOW_PROD_MOCK=true (exactly) is the only way mock works on the live site, and it shows the banner', async () => {
  const saved = { ...process.env }
  try {
    for (const v of ['', 'false', 'TRUE', '1', 'yes']) {
      Object.assign(process.env, { VERCEL_ENV: 'production', WHATSAPP_MODE: 'mock', ALLOW_PROD_MOCK: v, PHONE_VERIFICATION: '' })
      eq([phoneVerificationRequired(), testModeBannerOn(), (await sendTemplate('60123456789', 'otp', ['1'])).ok], [true, false, false], `ALLOW_PROD_MOCK=${v}`)
    }
    Object.assign(process.env, { ALLOW_PROD_MOCK: 'true' })
    eq(testModeBannerOn(), true)
    eq(phoneVerificationRequired(), false) // like a preview: PHONE_VERIFICATION decides
    eq((await sendTemplate('60123456789', 'order_confirmed', ['a', 'b', 'c', 'd', 'e', 'f'])).ok, true)
    eq(mockShowsCode(), true)
    Object.assign(process.env, { PHONE_VERIFICATION: 'required' })
    eq(phoneVerificationRequired(), true)
  } finally {
    process.env = saved
  }
})

test('YCloud: code via sendDirectly, updates via the queue; X-API-Key (no Bearer); E.164 numbers; errors kept', async () => {
  const saved = { ...process.env }
  const realFetch = globalThis.fetch
  const calls: { url: string; headers: Record<string, string>; body: any }[] = []
  let reply: { status: number; json: unknown } = { status: 200, json: { id: 'yc-1', status: 'accepted' } }
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) })
    return new Response(JSON.stringify(reply.json), { status: reply.status })
  }) as typeof fetch
  try {
    Object.assign(process.env, { VERCEL_ENV: 'production', ALLOW_PROD_MOCK: '', PHONE_VERIFICATION: 'off', WHATSAPP_MODE: 'ycloud', YCLOUD_API_KEY: 'k-test', YCLOUD_FROM_NUMBER: '+60 12-866 4836', WHATSAPP_TEMPLATE_LANG: '' })
    eq(phoneVerificationRequired(), true)
    eq(mockShowsCode(), false)
    const otp = await sendTemplate('60123456789', 'otp', ['654321'])
    eq([otp.ok, otp.messageId], [true, 'yc-1'])
    eq(calls[0].url, 'https://api.ycloud.com/v2/whatsapp/messages/sendDirectly')
    eq(calls[0].headers, { 'X-API-Key': 'k-test', 'Content-Type': 'application/json' })
    eq([calls[0].body.from, calls[0].body.to, calls[0].body.type], ['+60128664836', '+60123456789', 'template'])
    eq(calls[0].body.template.name, 'otp_verification')
    eq(calls[0].body.template.language, { code: 'en', policy: 'deterministic' })
    eq(calls[0].body.template.components, [
      { type: 'body', parameters: [{ type: 'text', text: '654321' }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: '654321' }] },
    ])

    await sendTemplate('60123456789', 'order_cancelled', ['Mei\nLing', 'SBH-0042', 'Sold out'], 'SBH-0042.tok 1/')
    eq(calls[1].url, 'https://api.ycloud.com/v2/whatsapp/messages')
    eq(calls[1].body.template.components[0].parameters[0].text, 'Mei · Ling')
    eq(calls[1].body.template.components[1], { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: 'SBH-0042.tok1' }] })

    reply = { status: 422, json: { error: { code: 'PARAM_INVALID', message: 'Template not approved', whatsappApiError: { code: 132001, message: 'Template name does not exist in the translation' } } } }
    eq((await sendTemplate('60123456789', 'order_ready', ['a', 'b', 'c', 'd'])).error, '132001: Template name does not exist in the translation')
    reply = { status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Invalid API key' } } }
    eq((await sendTemplate('60123456789', 'otp', ['1'])).error, 'UNAUTHORIZED: Invalid API key')
    reply = { status: 200, json: { id: 'yc-2', status: 'failed', errorCode: 'BALANCE_INSUFFICIENT', errorMessage: 'Top up' } }
    eq((await sendTemplate('60123456789', 'otp', ['1'])).error, 'BALANCE_INSUFFICIENT: Top up')

    const before = calls.length
    Object.assign(process.env, { YCLOUD_FROM_NUMBER: '' })
    eq((await sendTemplate('60123456789', 'otp', ['1'])).error, 'not configured')
    Object.assign(process.env, { WHATSAPP_MODE: 'cloud_api', YCLOUD_FROM_NUMBER: '+60128664836' })
    eq((await sendTemplate('60123456789', 'otp', ['1'])).error, 'not configured') // old value: fails closed
    eq(calls.length, before, 'nothing sent without a full YCloud setup')
  } finally {
    process.env = saved
    globalThis.fetch = realFetch
  }
})

done()
