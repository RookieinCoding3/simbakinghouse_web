// The owner dashboard (emulators only): 3 tabs + More, Live Orders pills
// and cards, last-4 search with two customers sharing the digits, Verify
// payment (receipt shown) → Mark ready & notify → scan the pickup QR →
// Mark collected, new-order alerts, afternoon-today switch, best-seller
// star, Store Settings (QR, slots, closed dates), price required, and the
// layouts at iPad landscape / portrait and phone widths.
// Run: npm run test:admin-live (seeds with scripts/seed-checkout.mjs).
import { chromium } from 'playwright'
import { getStorage } from 'firebase-admin/storage'
import { getApps } from 'firebase-admin/app'
import fs from 'fs'
import path from 'path'
import { qrVideo, cameraArgs } from './lib/fake-camera.mjs'
import { BASE_URL, db, createAdmin, check, assert, summary } from './lib/emu.mjs'
import { loginAdmin, waitForDoc } from './lib/phase2.mjs'
import { tinyPng } from './lib/png.mjs'

const OUT = process.env.SHOT_DIR || '.screenshots/admin-live'
fs.mkdirSync(OUT, { recursive: true })
const d = db()
const owner = await createAdmin('sim@test.local', 'owner')
const kl = (offsetDays = 0) => new Date(Date.now() + 8 * 3600_000 + offsetDays * 86400_000).toISOString().slice(0, 10)
const bucket = getStorage(getApps()[0]).bucket(`${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.appspot.com`)
await bucket.file('private/receipt_SBH-0101_1.png').save(tinyPng(300, 500, [230, 230, 250]), { contentType: 'image/png', resumable: false })

const now = new Date().toISOString()
const order = (id, over) => ({
  orderId: id, status: 'new', paymentStatus: 'unpaid', accessToken: `tok-${id}-0123456789abcdef`, fulfilment: 'pickup', notes: '',
  collectDate: kl(1), collectTime: '07:00', pickupSlot: { date: kl(1), start: '07:00', end: '07:30', session: 'morning', label: '7:00 – 7:30 AM' },
  items: [{ productId: 'co-flour', name: 'Bread flour 1kg', qty: 2, unitPriceSnapshot: 6.5, unitPriceSen: 650 }, { productId: 'co-butter', name: 'Butter block', qty: 1, unitPriceSnapshot: 12.9, unitPriceSen: 1290 }],
  estimatedTotal: 25.9, estimatedTotalSen: 2590, priceToConfirm: false, confirmedTotal: null, createdAt: now, updatedAt: now, statusHistory: [{ status: 'new', at: now }],
  ...over,
})
await d.collection('orders').doc('SBH-0101').set(order('SBH-0101', { status: 'confirmed', confirmedTotal: 25.9, confirmedTotalSen: 2590, customerName: 'Mei Ling', customerPhone: '60123456789', phoneLast4: '6789', paymentStatus: 'receipt_uploaded', receiptPath: 'private/receipt_SBH-0101_1.png', receiptUploadedAt: now }))
await d.collection('orders').doc('SBH-0102').set(order('SBH-0102', { customerName: 'Ahmad Faiz', customerPhone: '60193456789', phoneLast4: '6789' }))
await d.collection('orders').doc('SBH-0103').set(order('SBH-0103', { customerName: 'Priya', customerPhone: '60161112222', phoneLast4: '2222', status: 'paid', paymentStatus: 'verified', confirmedTotal: 25.9 }))

const browser = await chromium.launch()
const errors = []
async function newPage(viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, ...extra })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  return page
}

const ipad = await newPage({ width: 1180, height: 820 }, { hasTouch: true })
await loginAdmin(ipad, owner.email)

await check('/admin opens Today; every section is in the rail', async () => {
  await ipad.goto(`${BASE_URL}/admin`)
  await ipad.waitForURL('**/admin/overview')
  const bar = ipad.getByTestId('admin-sidebar')
  for (const n of ['Today', 'Live Orders', 'Products', 'Stock & Batches', 'Sale Events', 'Sales Report', 'Store Settings']) await bar.getByRole('link', { name: new RegExp(`^${n}`) }).waitFor()
  await bar.getByTestId('scan-button').waitFor()
  await bar.getByTestId('nav-orders').click()
  await ipad.waitForURL('**/admin/orders')
})

await check('Pending pill: cards show code, name, full phone, pickup slot and item count', async () => {
  await ipad.getByTestId('pill-pending').click()
  const card = ipad.locator('[data-order-id="SBH-0101"]')
  await card.waitFor()
  const t = (await card.innerText()).replace(/\s+/g, ' ').toLowerCase()
  for (const s of ['SBH-0101', 'Mei Ling', '+60 12-345 6789', '7:00 – 7:30 AM', '3 items', 'Receipt to check']) assert(t.includes(s.toLowerCase()), `card missing "${s}": ${t}`)
  await ipad.screenshot({ path: `${OUT}/01-ipad-live-orders.png` })
})

await check('search by last 4 digits lists both customers who share them, distinctly', async () => {
  await ipad.getByTestId('order-search').fill('6789')
  await ipad.getByTestId('order-search').press('Enter')
  await ipad.getByTestId('search-scope').waitFor()
  const codes = await ipad.getByTestId('card-code').allInnerTexts()
  const names = await ipad.getByTestId('card-name').allInnerTexts()
  assert(codes.includes('SBH-0101') && codes.includes('SBH-0102') && codes.length === 2, `codes ${codes}`)
  assert(names.includes('Mei Ling') && names.includes('Ahmad Faiz'), `names ${names}`)
  await ipad.screenshot({ path: `${OUT}/02-ipad-search-6789.png` })
})

await check('new order: Confirm first (no Verify payment yet); then a ready-typed WhatsApp message to send', async () => {
  await ipad.locator('[data-order-id="SBH-0102"]').click()
  const detail = ipad.getByTestId('order-split-detail')
  await detail.getByTestId('confirm-order').waitFor()
  assert((await detail.getByTestId('verify-payment').count()) === 0, 'Verify payment offered before Confirm')
  await ipad.screenshot({ path: `${OUT}/02b-ipad-confirm.png` })
  await detail.getByTestId('confirm-order').click()
  await waitForDoc('orders', 'SBH-0102', (o) => o.status === 'confirmed' && o.confirmedTotalSen === 2590)
  await waitForDoc('orders', 'SBH-0102', (o) => (o.notifications ?? []).some((n) => n.key === 'order_confirmed'))
  const href = decodeURIComponent(await detail.getByTestId('send-manually').getAttribute('href'))
  assert(href.startsWith('https://wa.me/60193456789?text=') && href.includes('SBH-0102') && href.includes('RM 25.90') && href.includes('/order/SBH-0102?t=tok-SBH-0102'), href)
  await ipad.locator('[data-order-id="SBH-0102"]').getByText('Waiting for payment').waitFor() // the search result card too
  await ipad.screenshot({ path: `${OUT}/02c-ipad-confirmed.png` })
})

await check('order alerts: admins only; only real push services accepted; saved and removed', async () => {
  const call = (method, body, headers = { Authorization: `Bearer ${owner.idToken}` }) =>
    fetch(`${BASE_URL}/api/admin/push`, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body && { body: JSON.stringify(body) }) })
  assert((await call('GET', null, {})).status === 401, 'key given without sign-in')
  const { publicKey } = await (await call('GET')).json()
  assert(Buffer.from(publicKey, 'base64url').length === 65, `key ${publicKey}`)
  const keys = { p256dh: publicKey, auth: 'AAAAAAAAAAAAAAAAAAAAAA' }
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://127.0.0.1/x']) {
    assert((await call('POST', { subscription: { endpoint, keys } })).status === 400, `accepted ${endpoint}`)
  }
  const endpoint = 'https://fcm.googleapis.com/fcm/send/test-device'
  assert((await call('POST', { subscription: { endpoint, keys } })).ok, 'real device refused')
  assert((await d.collection('pushSubscriptions').get()).size === 1, 'device not saved')
  assert((await call('DELETE', { endpoint })).ok && (await d.collection('pushSubscriptions').get()).size === 0, 'device not removed')
})

await check('receipt shown; Verify payment → paid, no extra message', async () => {
  await ipad.locator('[data-order-id="SBH-0101"]').click()
  const detail = ipad.getByTestId('order-split-detail')
  await detail.getByTestId('receipt-img').waitFor({ timeout: 15000 })
  assert(await detail.getByTestId('receipt-img').evaluate((i) => i.naturalWidth > 0), 'receipt image empty')
  await ipad.screenshot({ path: `${OUT}/03-ipad-verify.png` })
  await detail.getByTestId('verify-payment').click()
  await waitForDoc('orders', 'SBH-0101', (o) => o.status === 'paid' && o.paymentStatus === 'verified')
  // No WhatsApp for this step: two messages per order (confirmed, ready).
  assert(!((await d.collection('orders').doc('SBH-0101').get()).data().notifications ?? []).length, 'a message went out for the payment check')
  assert(!(await detail.getByTestId('send-manually').count()) && !(await detail.getByTestId('resend').count()), 'offers to send a payment message')
})

await check('Mark ready & notify → ready, bag-tag QR, order_ready message', async () => {
  await ipad.getByRole('button', { name: 'Clear' }).click()
  await ipad.getByTestId('pill-preparing').click()
  await ipad.locator('[data-order-id="SBH-0101"]').click()
  await ipad.getByTestId('mark-ready').click()
  await waitForDoc('orders', 'SBH-0101', (o) => o.status === 'ready')
  await waitForDoc('orders', 'SBH-0101', (o) => (o.notifications ?? []).some((n) => n.key === 'order_ready'))
})

await check('scanning the customer\'s pickup QR completes the order by itself; again → warning; not ready → warning', async () => {
  const ready = order('SBH-0110', { status: 'ready', paymentStatus: 'verified', customerName: 'Scan Me', customerPhone: '60161113333', phoneLast4: '3333', confirmedTotal: 25.9 })
  await d.collection('orders').doc('SBH-0110').set(ready)
  const view = await (await fetch(`${BASE_URL}/api/orders/SBH-0110?t=${ready.accessToken}`)).json()
  await ipad.getByTestId('scan-button').click()
  const modal = ipad.getByTestId('scan-modal')
  const scan = async (text) => {
    await modal.getByTestId('scan-manual').fill(text) // same path as the camera
    await modal.getByRole('button', { name: 'Open' }).click()
  }
  await scan(`SBH-0110.${view.pickupCode}`)
  await modal.getByText('Hand over the order.').waitFor()
  await waitForDoc('orders', 'SBH-0110', (o) => o.status === 'collected')
  await ipad.screenshot({ path: `${OUT}/04b-ipad-scan-done.png` })
  await modal.getByRole('button', { name: 'Next customer' }).click()
  await scan(`SBH-0110.${view.pickupCode}`)
  await modal.getByText('Stop: already collected').waitFor()
  await modal.getByRole('button', { name: 'Next customer' }).click()
  await scan('SBH-0103.00000000000000000000')
  await modal.getByText("Stop: don't hand over yet").waitFor()
  assert((await d.collection('orders').doc('SBH-0103').get()).data().status === 'paid', 'unready order moved')
  await modal.getByRole('button', { name: 'Close scanner' }).click()
})

await check('camera: reads a small QR away from the middle, completes the order; the same QR still in view is not read twice', async () => {
  const ready = order('SBH-0111', { status: 'ready', paymentStatus: 'verified', customerName: 'Camera Scan', customerPhone: '60161114444', phoneLast4: '4444', confirmedTotal: 25.9 })
  await d.collection('orders').doc('SBH-0111').set(ready)
  const view = await (await fetch(`${BASE_URL}/api/orders/SBH-0111?t=${ready.accessToken}`)).json()
  const film = `${OUT}/camera.y4m`
  qrVideo(film, `SBH-0111.${view.pickupCode}`)
  const b2 = await chromium.launch({ args: cameraArgs(path.resolve(film)) })
  try {
    const ctx = await b2.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['camera'] })
    const phone = await ctx.newPage()
    phone.on('pageerror', (e) => errors.push(`camera: ${e.message}`))
    await loginAdmin(phone, owner.email)
    await phone.getByTestId('scan-button-mobile').click()
    await phone.locator('[data-testid=scan-outcome][data-tone=done]').waitFor({ timeout: 20000 })
    await waitForDoc('orders', 'SBH-0111', (o) => o.status === 'collected')
    await phone.screenshot({ path: `${OUT}/04c-phone-done.png` })
    await phone.getByTestId('scan-next').click()
    await phone.locator('[data-testid=scan-camera][data-state=on]').waitFor()
    await phone.waitForTimeout(2500)
    const box = await phone.getByTestId('scan-camera').boundingBox()
    assert(Math.abs(box.width - box.height) < 2 && box.width > 340, `camera ${box.width}×${box.height}`)
    await phone.screenshot({ path: `${OUT}/04d-phone-camera.png` })
    assert(!(await phone.getByTestId('scan-outcome').count()), 'the same QR was read again')
  } finally {
    await b2.close()
    fs.unlinkSync(film)
  }
})

await check('Scan Order QR → that order, Mark collected', async () => {
  await ipad.getByTestId('scan-button').click()
  const modal = ipad.getByTestId('scan-modal')
  await modal.waitFor()
  // No camera in CI: the typed code takes the same path as a scan.
  await modal.getByTestId('scan-manual').fill('sbh-0101')
  await modal.getByRole('button', { name: 'Open' }).click()
  await modal.getByTestId('detail-code').waitFor()
  assert((await modal.getByTestId('detail-code').innerText()) === 'SBH-0101', 'wrong order opened')
  await modal.getByTestId('print-tag').waitFor()
  await ipad.screenshot({ path: `${OUT}/04-ipad-scan.png` })
  await modal.getByTestId('mark-collected').click()
  await waitForDoc('orders', 'SBH-0101', (o) => o.status === 'collected')
  await modal.getByRole('button', { name: 'Close scanner' }).click()
})

await check('new order and new receipt alerts appear without a refresh', async () => {
  await ipad.getByTestId('pill-pending').click()
  const t = new Date().toISOString()
  await d.collection('orders').doc('SBH-0104').set(order('SBH-0104', { customerName: 'New Customer', customerPhone: '60171234567', phoneLast4: '4567', createdAt: t, updatedAt: t }))
  await ipad.getByTestId('order-alerts').getByText(/New order SBH-0104/).waitFor({ timeout: 10000 })
  await ipad.locator('[data-order-id="SBH-0104"]').waitFor({ timeout: 10000 })
  const t2 = new Date(Date.now() + 1000).toISOString()
  await d.collection('orders').doc('SBH-0102').update({ paymentStatus: 'receipt_uploaded', receiptUploadedAt: t2, updatedAt: t2 })
  await ipad.getByTestId('order-alerts').getByText(/Receipt uploaded for SBH-0102/).waitFor({ timeout: 10000 })
})

await check('Today: two orders confirmed one after another; each shows it is working and moves on by itself', async () => {
  const t = new Date().toISOString()
  for (const id of ['SBH-0111', 'SBH-0112']) await d.collection('orders').doc(id).set(order(id, { customerName: `Quick ${id}`, customerPhone: '60175550000', phoneLast4: '0000', createdAt: t, updatedAt: t }))
  const page = await ipad.context().newPage()
  await page.goto(`${BASE_URL}/admin/overview`)
  const card = (id) => page.getByTestId('queue-order').filter({ hasText: id })
  await card('SBH-0112').first().waitFor({ timeout: 15000 })
  await page.route('**/transition', async (r) => { await new Promise((f) => setTimeout(f, 700)); await r.continue() })
  // The full reload is held back: the cards must move without it.
  await page.route('**/api/admin/dashboard', () => {})
  await card('SBH-0111').getByTestId('queue-confirm').click()
  await card('SBH-0112').getByTestId('queue-confirm').click()
  assert((await page.getByText('Confirming…').count()) === 2, 'both should be working')
  await card('SBH-0111').getByTestId('queue-remind').waitFor({ timeout: 10000 })
  await card('SBH-0112').getByTestId('queue-remind').waitFor({ timeout: 10000 })
  await page.close()
  for (const id of ['SBH-0111', 'SBH-0112']) await d.collection('orders').doc(id).delete()
})

await check('Verify payment says it is working, then shows the next step', async () => {
  const t = new Date().toISOString()
  await d.collection('orders').doc('SBH-0113').set(order('SBH-0113', { status: 'confirmed', confirmedTotal: 25.9, confirmedTotalSen: 2590, customerName: 'Quick pay', customerPhone: '60175550000', phoneLast4: '0000', createdAt: t, updatedAt: t }))
  const page = await ipad.context().newPage()
  await page.goto(`${BASE_URL}/admin/orders/SBH-0113`)
  await page.route('**/transition', async (r) => { await new Promise((f) => setTimeout(f, 700)); await r.continue() })
  await page.getByTestId('verify-payment').click()
  await page.getByText('Verifying…').waitFor({ timeout: 500 })
  await page.getByTestId('mark-ready').waitFor({ timeout: 10000 })
  await page.close()
  await d.collection('orders').doc('SBH-0113').delete()
})

await check('iPad: after Verify payment the same order stays open with its next step, and leaves the Pending list', async () => {
  const t = new Date().toISOString()
  await d.collection('orders').doc('SBH-0114').set(order('SBH-0114', { status: 'confirmed', confirmedTotal: 25.9, confirmedTotalSen: 2590, customerName: 'Stay here', customerPhone: '60175550000', phoneLast4: '0000', createdAt: t, updatedAt: t }))
  const page = await ipad.context().newPage()
  await page.goto(`${BASE_URL}/admin/orders`)
  await page.getByTestId('pill-pending').click()
  await page.locator('[data-order-id="SBH-0114"]').click()
  const detail = page.getByTestId('order-split-detail')
  await detail.getByTestId('detail-code').filter({ hasText: 'SBH-0114' }).waitFor()
  await detail.getByTestId('verify-payment').click()
  await detail.getByTestId('mark-ready').waitFor({ timeout: 10000 })
  await detail.getByText('Payment verified').first().waitFor()
  assert((await detail.getByTestId('detail-code').innerText()).trim() === 'SBH-0114', 'jumped to another order')
  await page.locator('[data-order-id="SBH-0114"]').waitFor({ state: 'detached', timeout: 5000 })
  await page.screenshot({ path: `${OUT}/09b-ipad-after-verify.png` })
  await page.close()
})

// A phone that slept: requests are taken but never answered, as on iOS.
async function deadPhone(url) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  await loginAdmin(page, owner.email)
  await page.goto(`${BASE_URL}${url}`)
  await page.getByTestId('pill-all').click()
  await page.locator('[data-order-id="SBH-0114"]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(500)
  let dead = true
  await ctx.route(/Listen\/channel/, (r) => (dead ? undefined : r.continue()))
  await page.reload()
  await page.getByText('Updating…').waitFor({ timeout: 10000 })
  await d.collection('orders').doc('SBH-0114').update({ status: 'ready', updatedAt: new Date().toISOString() })
  await page.waitForTimeout(1500)
  assert(await page.getByText('Updating…').isVisible(), 'connection was not dead: this test proves nothing')
  dead = false
  return { ctx, page }
}
const isReady = (page) => page.locator('[data-order-id="SBH-0114"]').getByText(/^Ready/).waitFor({ timeout: 6000 })
async function pull(page, to = 420) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 200 }] })
  for (let y = 220; y <= to; y += 20) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y }] })
  if (page.url().endsWith('/orders')) await page.screenshot({ path: `${OUT}/10-phone-pull.png` })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

await check('phone app with a dead connection: pull down brings the new status, without closing the app', async () => {
  const { ctx, page } = await deadPhone('/admin/orders')
  await pull(page, 260)
  assert(await page.getByText('Updating…').isVisible(), 'a small pull should do nothing')
  await pull(page)
  await isReady(page)
  await page.getByText('Up to date').waitFor({ timeout: 5000 })
  // Never on a page with a form being filled in.
  await page.goto(`${BASE_URL}/admin/settings`)
  await page.getByRole('heading', { name: 'Store settings' }).waitFor()
  await pull(page)
  assert(!(await page.getByText(/Refreshing|Up to date/).count()), 'refreshed on a form page')
  await ctx.close()
})

await check('phone app with a dead connection: coming back to it brings the new status by itself', async () => {
  await d.collection('orders').doc('SBH-0114').update({ status: 'paid' })
  const { ctx, page } = await deadPhone('/admin/orders')
  const show = (v) => page.evaluate((s) => { Object.defineProperty(document, 'visibilityState', { value: s, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, v)
  await show('hidden')
  await page.waitForTimeout(3200)
  await show('visible')
  await isReady(page)
  await ctx.close()
  await d.collection('orders').doc('SBH-0114').delete()
})

await check('"Afternoon pickup today" switch turns today\'s afternoon on and off', async () => {
  await ipad.getByTestId('afternoon-today').click()
  await waitForDoc('settings', 'shop', (s) => (s.pickup?.afternoonDates ?? []).includes(kl(0)))
  await ipad.getByTestId('afternoon-today').click()
  await waitForDoc('settings', 'shop', (s) => !(s.pickup?.afternoonDates ?? []).includes(kl(0)))
})

await check('Products: best-seller star', async () => {
  await ipad.goto(`${BASE_URL}/admin/products`)
  const row = ipad.locator('li', { hasText: 'Butter block' })
  await row.getByTestId('best-toggle').click()
  await waitForDoc('products', 'co-butter', (p) => p.isBestSeller === true && p.featured === true)
  await ipad.screenshot({ path: `${OUT}/05-ipad-products.png` })
})

const shopHtml = async () => (await fetch(`${BASE_URL}/products`)).text()

await check('several products can be switched one after another, without waiting', async () => {
  const star = (name) => ipad.locator('li', { hasText: name }).getByTestId('best-toggle')
  const flourWas = (await d.collection('products').doc('co-flour').get()).get('isBestSeller') === true
  const pressed = (name, on) => ipad.locator('li', { hasText: name }).locator(`[data-testid="best-toggle"][aria-pressed="${on}"]`).waitFor({ timeout: 1000 })
  await star('Butter block').click()
  await star('Bread flour 1kg').click()
  await pressed('Butter block', false)
  await pressed('Bread flour 1kg', !flourWas)
  await waitForDoc('products', 'co-butter', (p) => p.isBestSeller === false)
  await waitForDoc('products', 'co-flour', (p) => p.isBestSeller === !flourWas)
  await star('Bread flour 1kg').click()
  await waitForDoc('products', 'co-flour', (p) => p.isBestSeller === flourWas)
})

await check('saving a product shows in the shop straight away, not 5 minutes later', async () => {
  assert(!(await shopHtml()).includes('Butter block fresh'), 'new name already there')
  await ipad.locator('li', { hasText: 'Butter block' }).getByRole('link').first().click()
  await ipad.getByLabel('Name', { exact: true }).fill('Butter block fresh')
  await ipad.getByRole('button', { name: 'Save product' }).click()
  await ipad.waitForURL('**/admin/products')
  assert((await shopHtml()).includes('Butter block fresh'), 'shop still shows the old product')
  await d.collection('products').doc('co-butter').update({ name: 'Butter block' })
})

await check('the switches in the product list also refresh the shop; strangers cannot ask for it', async () => {
  const answered = ipad.waitForResponse('**/api/admin/shop/refresh')
  await ipad.locator('li', { hasText: 'Butter block' }).getByRole('button', { name: 'In stock' }).click()
  assert((await answered).status() === 200, 'refresh failed')
  assert(!(await shopHtml()).includes('Butter block fresh'), 'shop was not refreshed')
  await ipad.locator('li', { hasText: 'Butter block' }).getByRole('button', { name: 'Out of stock' }).click()
  await waitForDoc('products', 'co-butter', (p) => p.inStock === true)
  assert((await fetch(`${BASE_URL}/api/admin/shop/refresh`, { method: 'POST' })).status === 401, 'open to anyone')
})

await check('Products opens at once when the admin is opened again, even while the database is slow', async () => {
  const again = await ipad.context().newPage()
  let hold = true
  await again.route(/documents:runQuery|Listen\/channel/, async (r) => {
    while (hold) await new Promise((f) => setTimeout(f, 100))
    await r.continue().catch(() => {})
  })
  await again.goto(`${BASE_URL}/admin/products`)
  await again.getByText('Butter block').first().waitFor({ timeout: 8000 })
  await again.getByText('Refreshing…').waitFor()
  hold = false
  await again.close()
})

await check('product price is required for online sizes', async () => {
  const res = await fetch(`${BASE_URL}/api/admin/products/co-butter`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.idToken}` },
    body: JSON.stringify({ name: 'Butter block', category: 'Dairy', baseUnit: 'pc', lowStockThresholdMilli: 0, sellUnits: [{ label: '1 pc', factorMilli: 1000, priceSen: null, channel: 'both' }] }),
  })
  assert(res.status === 400 && /price/i.test((await res.json()).error), `status ${res.status}`)
})

await check('Store Settings: replace QR, switch a slot off, close a date; saved', async () => {
  await ipad.goto(`${BASE_URL}/admin/settings`)
  await ipad.getByTestId('qr-input').setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer: tinyPng(300, 300, [0, 0, 0]) })
  await ipad.getByTestId('slot-switch').first().click()
  await ipad.getByTestId('closed-date-input').fill(kl(2))
  await ipad.getByTestId('closed-date-add').click()
  await ipad.getByTestId('slots-preview').waitFor()
  await ipad.screenshot({ path: `${OUT}/06-ipad-settings.png`, fullPage: true })
  await ipad.getByTestId('save-settings').click()
  const s = await waitForDoc('settings', 'shop', (x) => x.duitNowQrPath === 'private/duitnow-qr' && (x.pickup?.closedDates ?? []).includes(kl(2)))
  assert(s.pickup.disabledSlots.includes('06:30') && s.shopOpensAt === '6:30 AM', JSON.stringify(s.pickup.disabledSlots))
})

const portrait = await newPage({ width: 820, height: 1180 }, { hasTouch: true })
await loginAdmin(portrait, owner.email)
await check('iPad portrait: list + detail usable', async () => {
  await portrait.goto(`${BASE_URL}/admin/orders`)
  await portrait.getByTestId('order-card').first().waitFor()
  await portrait.screenshot({ path: `${OUT}/07-ipad-portrait.png` })
})

const phone = await newPage({ width: 375, height: 812 }, { isMobile: true, hasTouch: true })
await loginAdmin(phone, owner.email)
await check('phone: bottom tabs (Today, Orders, Products, Stock, More) and a Scan button', async () => {
  await phone.goto(`${BASE_URL}/admin/orders`)
  await phone.getByTestId('order-card').first().waitFor()
  await phone.getByTestId('scan-button-mobile').waitFor()
  await phone.getByTestId('tab-more').waitFor()
  const scroll = await phone.evaluate(() => document.documentElement.scrollWidth)
  assert(scroll <= 375, `horizontal scroll: ${scroll}px`)
  await phone.screenshot({ path: `${OUT}/08-phone-orders.png` })
  await phone.locator('[data-order-id="SBH-0102"]').click()
  await phone.getByTestId('order-detail').waitFor()
  await phone.screenshot({ path: `${OUT}/09-phone-order.png`, fullPage: true })
})

await check('camera allowed on /admin pages only (Scan Order QR)', async () => {
  const admin = (await fetch(`${BASE_URL}/admin/orders`, { redirect: 'manual' })).headers.get('permissions-policy') ?? ''
  const shop = (await fetch(`${BASE_URL}/`)).headers.get('permissions-policy') ?? ''
  assert(admin.includes('camera=(self)'), `admin: ${admin}`)
  assert(shop.includes('camera=()'), `shop: ${shop}`)
})

await check('no page errors', async () => assert(errors.length === 0, errors.join(' | ')))

await browser.close()
process.exit(summary() > 0 ? 1 : 0)
