// WhatsApp templates (lib/whatsapp.ts) and the order messages built from
// them (lib/server/orderNotifications.ts): shapes Meta accepts.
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
  eq(orderMessageParams('order_ready', order, base)[4], `${base}/order/SBH-0042?t=tok123#pickup-qr`)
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
    Object.assign(process.env, { WHATSAPP_MODE: 'cloud_api', WHATSAPP_ACCESS_TOKEN: '', WHATSAPP_PHONE_NUMBER_ID: '' })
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

done()
