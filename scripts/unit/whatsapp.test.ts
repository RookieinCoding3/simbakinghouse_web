// WhatsApp templates (lib/whatsapp.ts) and the order messages built from
// them (lib/server/orderNotifications.ts): shapes Meta accepts.
import { TEMPLATES, cleanParam, renderTemplate, type TemplateKey } from '../../lib/whatsapp'
import { orderMessageParams } from '../../lib/server/orderNotifications'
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

test('order messages: links carry the order token; cancel links reorder; ready links the pickup QR', () => {
  const base = 'https://www.simbakinghouse.com.my'
  const received = orderMessageParams('order_received', order, base)
  eq(received[2], '2 x Bread flour (1 kg), 1 x Butter')
  eq(received[3], '25.90')
  eq(received[4], 'Wed, 23 Dec 2026 · 7:00 – 7:30 AM')
  eq(received[5], `${base}/order/SBH-0042?t=tok123`)
  eq(orderMessageParams('order_ready', order, base)[4], `${base}/order/SBH-0042?t=tok123#pickup-qr`)
  eq(orderMessageParams('order_cancelled', order, base)[3], `${base}/order/SBH-0042?t=tok123&reorder=true`)
  const text = renderTemplate('order_cancelled' as TemplateKey, orderMessageParams('order_cancelled', order, base))
  ok(text.includes('Reason: Out of butter'), text)
})

done()
