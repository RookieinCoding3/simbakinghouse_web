// The customer journey at 375 px: home → shop (+/-) → checkout (live phone
// check, WhatsApp code, pickup slot) → order page (DuitNow QR, receipt
// upload) → Sim verifies, marks ready (pickup QR) → a cancelled order is
// reordered in one tap. Plus the server refusing what the page would never
// send. Run: npm run test:checkout (emulators only).
import { chromium } from 'playwright'
import { BASE_URL, db, createAdmin, check, assert, summary } from './lib/emu.mjs'
import { tinyPng } from './lib/png.mjs'
import fs from 'fs'

const OUT = process.env.SHOT_DIR || '.screenshots/checkout'
fs.mkdirSync(OUT, { recursive: true })
const d = db()
const admin = await createAdmin('owner-checkout@test.local', 'owner')
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) return v
    await new Promise((r) => setTimeout(r, 250))
  }
}
const transition = (orderId, to, extra = {}) =>
  fetch(`${BASE_URL}/api/admin/orders/${orderId}/transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.idToken}` },
    body: JSON.stringify({ to, ...extra }),
  })

let orderId = null
let token = null

await check('home: hero, how to order; no placeholders, Chinese toggle or photo-less product', async () => {
  await page.goto(`${BASE_URL}/`)
  await page.getByTestId('hero-order-now').waitFor()
  const text = await page.locator('body').innerText()
  assert(!text.includes('Photo coming soon'), 'placeholder still shown')
  assert(!text.includes('中文'), 'Chinese toggle still shown')
  assert(!/Not sure what to buy/i.test(text), 'duplicate "Not sure what to buy"')
  // The home page shows only products with a photo; the shop lists every one.
  assert((await page.locator('main').getByText('Bread flour 1kg').count()) === 0, 'product without a photo on the home page')
  assert((await page.getByTestId('how-to-order').innerText()).includes('DuitNow QR'), 'how to order not updated')
  await shot('01-home')
})

await check('shop: unpriced products hidden, unpriced sizes hidden, one heading per aisle', async () => {
  await page.goto(`${BASE_URL}/products`)
  await page.getByTestId('product-grid').waitFor()
  const names = await page.getByTestId('product-card').locator('h3').allInnerTexts()
  assert(names.includes('Bread flour 1kg'), names.join('|'))
  const aisles = await page.getByTestId('product-grid').locator('h2').allInnerTexts()
  assert(aisles.join('|') === 'Baking|Dairy|Decor|Flour', `aisles ${aisles}`)
  assert(!names.includes('Mystery unpriced item'), 'unpriced product shown')
  await page.locator('[data-product-id="co-sizes"]').getByTestId('choose-size').click()
  await page.waitForURL(/\/products\/[a-z0-9-]+$/)
  await page.getByRole('radio').first().waitFor() // (the URL changes while the loading screen is still up)
  const sizes = await page.getByRole('radio').allInnerTexts()
  assert(sizes.length === 2 && !sizes.some((s) => s.includes('1 kg')), `sizes ${sizes}`)
  await page.goBack()
  await page.getByTestId('product-grid').waitFor()
})

await check('shop: + Add then − / + stepper; sticky cart bar shows count and subtotal', async () => {
  const card = page.locator('[data-product-id="co-flour"]')
  await card.getByTestId('quick-add').click()
  await card.getByRole('button', { name: /Add one more/ }).click()
  assert((await card.getByTestId('qty-value').innerText()) === '2', 'stepper not 2')
  await page.locator('[data-product-id="co-butter"]').getByTestId('quick-add').click()
  const bar = await page.getByTestId('mobile-cart-bar').innerText()
  assert(bar.includes('3 items') && bar.includes('25.90'), `bar: ${bar}`)
  await shot('02-shop')
})

await check('checkout: phone turns red while invalid, Place order disabled', async () => {
  await page.getByTestId('mobile-cart-checkout').click()
  await page.waitForURL('**/checkout')
  await page.fill('#name', 'Mei Ling')
  await page.fill('#phone', '04-1234567')
  const hint = await page.getByTestId('phone-hint').innerText()
  assert(hint.includes('starting with 01'), `hint: ${hint}`)
  const border = await page.getByTestId('phone-input').evaluate((el) => getComputedStyle(el).borderColor)
  assert(border === 'rgb(180, 35, 24)', `border ${border}`)
  assert(await page.getByTestId('place-order').isDisabled(), 'submit enabled with a bad number')
  await shot('03-checkout-bad-phone')
})

await check('checkout: WhatsApp code verifies the number', async () => {
  await page.fill('#phone', '012-345 6789')
  await page.getByTestId('send-code').click()
  const code = (await page.getByTestId('dev-code').locator('strong').innerText()).trim()
  assert(/^\d{6}$/.test(code), `code ${code}`)
  await page.getByTestId('otp-input').fill('000000' === code ? '111111' : '000000')
  await page.getByText(/isn.t right/).waitFor()
  await page.getByTestId('otp-input').fill(code)
  await page.getByTestId('verified').waitFor()
})

await check('pickup picker: a few times at once; closed days and past times greyed out and not selectable', async () => {
  // A second page whose clock says 9:10 AM today (the page follows the server's clock).
  const p = await ctx.newPage()
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
  const at = Date.parse(`${today}T09:10:00+08:00`)
  await p.route('**/api/checkout/token', (r) => r.fulfill({ json: { issuedAt: at, token: 'x' } }))
  await p.goto(`${BASE_URL}/checkout`)
  await p.getByRole('radio', { name: /^Today/ }).click()
  assert((await p.getByTestId('pickup-part').first().isDisabled()), 'Early still selectable at 9:10')
  const off = p.getByTestId('pickup-slot-off')
  assert((await off.count()) > 0 && (await off.evaluateAll((els) => els.every((e) => e.disabled))), 'past times selectable')
  assert((await off.first().getAttribute('data-start')) === '09:00', 'first greyed time')
  assert((await p.getByTestId('pickup-slot').first().getAttribute('data-start')) === '10:30', 'first open time')
  assert((await p.getByTestId('pickup-slot').count()) + (await off.count()) <= 6, 'too many times at once')
  await p.getByRole('radiogroup', { name: 'Pickup day' }).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140))
  await p.screenshot({ path: `${OUT}/04a-pickup-picker.png` })
  await p.getByTestId('pickup-slot').first().click()
  assert((await p.getByTestId('pickup-chosen').innerText()).includes('Pickup Today, 10:30'), 'choice not confirmed')
  await p.close()
})

await check('checkout: pick a slot, agree, place order → order page with token', async () => {
  const days = await page.getByTestId('pickup-day').allInnerTexts()
  assert(days.length >= 7, `only ${days.length} days`)
  const slots = await page.getByTestId('pickup-slot').allInnerTexts()
  assert(slots.every((s) => !/^(1|2|3|4|5):\d\d – .* PM$/.test(s) || s.startsWith('12')), `afternoon slot offered: ${slots}`)
  await page.getByTestId('pickup-slot').first().click()
  await page.getByTestId('consent').check()
  assert((await page.getByTestId('checkout-no-refunds').innerText()).includes('non-returnable and non-refundable'), 'no-refunds notice')
  assert(await page.getByTestId('place-order').isEnabled(), 'Place order still disabled with everything filled in')
  // (allow the 150 ms colour transition from the disabled style)
  const bg = await until(async () => {
    const c = await page.getByTestId('place-order').evaluate((el) => getComputedStyle(el).backgroundColor)
    return c === 'rgb(35, 23, 18)' ? c : null // espresso (bg-ink on the shop)
  }, 2000)
  assert(bg, 'Place order still looks disabled with everything filled in')
  await shot('04-checkout-ready')
  await page.waitForTimeout(3100) // a form sent under 3 s after opening is refused as a bot
  const sent = page.waitForResponse((r) => r.url().endsWith('/api/orders') && r.request().method() === 'POST')
  await page.getByTestId('place-order').click()
  const res = await sent
  const age = Date.now() - res.request().postDataJSON().formIssuedAt
  console.log(`      (checkout form was ${age} ms old; under 3000 is refused as a bot)`)
  assert(res.status() === 201, `order refused ${res.status()} ${await res.text()} (form ${age} ms old)`)
  await page.waitForURL(/\/order\/SBH-\d+\?t=/)
  const url = new URL(page.url())
  orderId = url.pathname.split('/').pop()
  token = url.searchParams.get('t')
  assert(token && token.length >= 20, 'no token')
})

await check('order: nothing to pay until Sim confirms (no QR, receipt refused, no message yet)', async () => {
  await page.getByText('Waiting for Sim to confirm').waitFor()
  assert((await page.getByTestId('pay-block').count()) === 0, 'asked to pay before confirming')
  assert((await fetch(`${BASE_URL}/api/orders/${orderId}/qr?t=${token}`)).status === 404, 'QR served before confirming')
  const form = new FormData()
  form.set('t', token)
  form.set('file', new Blob([tinyPng(40, 40, [1, 2, 3])], { type: 'image/png' }), 'r.png')
  assert((await fetch(`${BASE_URL}/api/orders/${orderId}/receipt`, { method: 'POST', body: form })).status === 409, 'receipt accepted before confirming')
  assert(!((await d.collection('orders').doc(orderId).get()).data().notifications ?? []).length, 'customer messaged before Sim confirmed')
  await shot('05-order-waiting')
})

await check('left the order page by accident: the strip, the footer and the sign-in window all lead back', async () => {
  await page.goto(`${BASE_URL}/`)
  const strip = page.getByTestId('open-order-strip')
  await strip.waitFor()
  assert((await strip.innerText()).includes('Waiting for Sim to confirm') && (await strip.innerText()).includes(orderId), await strip.innerText())
  await shot('05a-home-open-order')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Your orders' }).click()
  await page.waitForURL('**/orders')
  await page.getByTestId('saved-order').filter({ hasText: orderId }).waitFor()
  assert((await strip.count()) === 0, 'strip repeated on Your orders')
  await shot('05b-your-orders')
  await page.goto(`${BASE_URL}/products`)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByTestId('signin-your-orders').waitFor()
  await page.waitForTimeout(400) // fade-in
  await page.screenshot({ path: `${OUT}/05c-sign-in.png` })
  await page.getByTestId('signin-your-orders').click()
  await page.waitForURL('**/orders')
  // A mistyped link must not replace the good one saved here.
  await page.goto(`${BASE_URL}/order/${orderId}?t=wrong-token-000000000000`)
  await page.getByText('Older orders: enter').waitFor()
  await page.goto(`${BASE_URL}/`)
  await strip.getByRole('link').first().click()
  await page.waitForURL(new RegExp(`/order/${orderId}\\?t=`))
  await page.getByText('Waiting for Sim to confirm').waitFor()
})

await check('another browser sees no orders', async () => {
  const other = await browser.newContext()
  const p = await other.newPage()
  await p.goto(`${BASE_URL}/orders`)
  await p.getByTestId('no-saved-orders').waitFor()
  assert((await p.getByTestId('open-order-strip').count()) === 0, 'strip shown to a stranger')
  await other.close()
})

await check('Sim confirms → the open order page turns into the payment page by itself', async () => {
  const res = await transition(orderId, 'confirmed')
  assert(res.ok, `confirm ${res.status} ${await res.text()}`)
  const o = (await d.collection('orders').doc(orderId).get()).data()
  assert(o.status === 'confirmed' && o.confirmedTotalSen === 2590, JSON.stringify({ s: o.status, t: o.confirmedTotalSen }))
  const home = await ctx.newPage()
  await home.goto(`${BASE_URL}/`)
  assert((await home.getByTestId('open-order-strip').innerText()).includes('Pay now'), 'strip does not ask for payment')
  await home.close()
  await page.getByTestId('pay-block').waitFor({ timeout: 25000 }) // the page's own 15 s refresh
})

await check('order: QR and exact total shown; receipt upload marks receipt_uploaded', async () => {
  await page.getByTestId('pay-block').waitFor()
  assert((await page.getByTestId('pay-total').innerText()).includes('25.90'), 'total')
  const qrOk = await until(() => page.getByTestId('duitnow-qr').evaluate((img) => img.complete && img.naturalWidth > 0))
  assert(qrOk, 'QR image did not load')
  await shot('05-order-pay')
  await page.getByTestId('receipt-input').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: tinyPng(400, 600, [240, 240, 240]) })
  await page.getByTestId('receipt-uploaded').waitFor({ timeout: 15000 })
  const o = (await d.collection('orders').doc(orderId).get()).data()
  assert(o.paymentStatus === 'receipt_uploaded' && o.receiptPath.startsWith('private/receipt_'), JSON.stringify({ ps: o.paymentStatus, p: o.receiptPath }))
  assert(o.pickupSlot?.label && o.collectTime === o.pickupSlot.start, 'pickup slot not stored')
  await shot('06-order-receipt')
})

await check('order confirmed on WhatsApp (mock) and recorded on the order', async () => {
  const ok = await until(async () => ((await d.collection('orders').doc(orderId).get()).data().notifications ?? []).some((n) => n.key === 'order_confirmed' && n.ok))
  assert(ok, 'order_confirmed not recorded')
})

await check('server refuses a slot outside the rules and an unverified number', async () => {
  const tokenRes = await (await fetch(`${BASE_URL}/api/checkout/token`)).json()
  await new Promise((r) => setTimeout(r, 3100))
  const body = (over) =>
    JSON.stringify({ customerName: 'X', customerPhone: '0198765432', fulfilment: 'pickup', collectDate: new Date(Date.now() + 86400000 + 8 * 3600000).toISOString().slice(0, 10), collectTime: '10:00', items: [{ productId: 'co-flour', name: 'f', qty: 1 }], formIssuedAt: tokenRes.issuedAt, formToken: tokenRes.token, ...over })
  const slot = await fetch(`${BASE_URL}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body({ collectTime: '14:00' }) })
  assert(slot.status === 400, `out-of-hours slot: ${slot.status}`)
  const unverified = await fetch(`${BASE_URL}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body({}) })
  assert(unverified.status === 403 && (await unverified.json()).needsVerification, `unverified: ${unverified.status}`)
})

await check('Sim verifies payment → paid + payment_verified message; page updates', async () => {
  const res = await transition(orderId, 'paid')
  assert(res.ok, `transition ${res.status} ${await res.text()}`)
  const o = (await d.collection('orders').doc(orderId).get()).data()
  assert(o.paymentStatus === 'verified' && o.confirmedTotal === 25.9, JSON.stringify({ ps: o.paymentStatus, t: o.confirmedTotal }))
  assert(await until(async () => ((await d.collection('orders').doc(orderId).get()).data().notifications ?? []).some((n) => n.key === 'payment_verified')), 'no payment_verified')
  await page.reload()
  await page.getByText('Payment verified').waitFor()
})

await check('Mark ready → pickup QR on the order page', async () => {
  assert((await transition(orderId, 'ready')).ok, 'ready failed')
  await page.goto(`${BASE_URL}/order/${orderId}?t=${token}`)
  await page.getByTestId('ready-block').waitFor()
  assert(await until(() => page.getByTestId('pickup-qr').isVisible()), 'pickup QR not shown')
  await shot('07-order-ready')
})

await check('pickup QR: a wrong code is refused, the real one completes the order, twice is reported', async () => {
  const { pickupCode } = await (await fetch(`${BASE_URL}/api/orders/${orderId}?t=${token}`)).json()
  assert(/^[0-9a-f]{20}$/.test(pickupCode), `code ${pickupCode}`)
  assert((await transition(orderId, 'collected', { pickupCode: '0'.repeat(20) })).status === 403, 'forged code accepted')
  assert((await d.collection('orders').doc(orderId).get()).data().status === 'ready', 'forged code moved the order')
  assert((await transition(orderId, 'collected', { pickupCode })).ok, 'real code refused')
  assert((await (await transition(orderId, 'collected', { pickupCode })).json()).unchanged === true, 'second scan not reported')
  const after = await (await fetch(`${BASE_URL}/api/orders/${orderId}?t=${token}`)).json()
  assert(after.status === 'collected' && !after.pickupCode, 'code still given out after collection')
  const checked = page.waitForResponse((r) => r.url().includes(`/api/orders/${orderId}?t=`))
  await page.goto(`${BASE_URL}/products`)
  await checked
  await page.waitForTimeout(500)
  assert((await page.getByTestId('open-order-strip').count()) === 0, 'strip still shown after collection')
})

await check('a cancelled order: reason + one-tap reorder (out-of-stock flagged)', async () => {
  const id = 'SBH-9001'
  const t = 'reorder-test-token-0123456789'
  const now = new Date().toISOString()
  await d.collection('orders').doc(id).set({
    orderId: id, status: 'cancelled', cancelReason: 'Flour delivery was late, sorry!', accessToken: t, paymentStatus: 'unpaid',
    customerName: 'Ali', customerPhone: '60198765432', phoneLast4: '5432', fulfilment: 'pickup', collectDate: null, collectTime: null, notes: '',
    items: [{ productId: 'co-butter', name: 'Butter block', qty: 2, unitPriceSnapshot: 12.9 }, { productId: 'co-gone', name: 'Discontinued sprinkles', qty: 1, unitPriceSnapshot: 3 }],
    estimatedTotal: 28.8, confirmedTotal: null, createdAt: now, updatedAt: now, statusHistory: [],
  })
  // The cancel message's button URL: /reorder?orderId={{1}}, {{1}} = "<code>.<token>".
  await page.goto(`${BASE_URL}/reorder?orderId=${id}.${t}`)
  await page.waitForURL(`**/order/${id}?t=${t}&reorder=true`)
  assert((await page.getByTestId('cancel-reason').innerText()).includes('late'), 'reason')
  await shot('08-cancelled')
  await page.getByTestId('reorder').click()
  await page.waitForURL('**/checkout')
  const notice = await page.getByTestId('reorder-notice').innerText()
  assert(notice.includes('1 item') && notice.includes('Discontinued sprinkles') && notice.includes('out of stock'), notice)
  assert((await page.getByTestId('checkout-total').innerText()).includes('25.80'), 'cart total')
  await shot('09-reorder-checkout')
})

await check('older order without a token opens with the last 4 digits', async () => {
  const id = 'SBH-0500'
  const now = new Date().toISOString()
  await d.collection('orders').doc(id).set({ orderId: id, status: 'new', customerName: 'Old', customerPhone: '60111222333', phoneLast4: '2333', fulfilment: 'pickup', collectDate: '2026-01-02', collectTime: '09:00', notes: '', items: [{ productId: 'x', name: 'Old item', qty: 1, unitPriceSnapshot: null }], estimatedTotal: 0, priceToConfirm: true, confirmedTotal: null, createdAt: now, updatedAt: now, statusHistory: [] })
  const ok = await fetch(`${BASE_URL}/api/orders/${id}?last4=2333`)
  const view = await ok.json()
  assert(ok.ok && view.awaitingTotal === true && view.paymentDue === false, JSON.stringify(view))
  assert((await fetch(`${BASE_URL}/api/orders/${orderId}?last4=6789`)).status === 404, 'new order opened by last4')
})

await browser.close()
process.exit(summary() > 0 ? 1 : 0)
