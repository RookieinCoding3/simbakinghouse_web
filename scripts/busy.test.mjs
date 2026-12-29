// What happens when things happen twice, or all at once (emulators only):
// the same order sent twice, a lost answer, two tabs, a receipt arriving
// while the payment is verified, two buyers for the last piece, a crowd.
// Run: npm run test:busy (seeds with scripts/seed-checkout.mjs).
import { chromium } from 'playwright'
import { getStorage } from 'firebase-admin/storage'
import { getApps } from 'firebase-admin/app'
import { BASE_URL, db, createAdmin, createUser, check, assert, summary } from './lib/emu.mjs'
import { tinyPng } from './lib/png.mjs'

const d = db()
const owner = await createAdmin('busy@test.local', 'owner')
const bucket = getStorage(getApps()[0]).bucket(`${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.appspot.com`)
const tomorrow = new Date(Date.now() + 8 * 3600_000 + 86400_000).toISOString().slice(0, 10)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const count = async () => (await d.collection('orders').count().get()).data().count
let n = 0
const person = () => ({ phone: `6011${String(10000000 + ++n)}`, ip: `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}` })
const clearLimits = async () => { for (const s of (await d.collection('rateLimits').get()).docs) await s.ref.delete() }

const form = await (await fetch(`${BASE_URL}/api/checkout/token`)).json()
await sleep(3200)
async function place(who, over = {}) {
  const t0 = Date.now()
  const res = await fetch(`${BASE_URL}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': who.ip },
    body: JSON.stringify({ customerName: 'Busy', customerPhone: who.phone, fulfilment: 'pickup', collectDate: tomorrow, collectTime: '08:00', notes: '', items: [{ productId: 'co-butter', name: 'x', qty: 1 }], company: '', formIssuedAt: form.issuedAt, formToken: form.token, ...over }),
  })
  return { status: res.status, json: await res.json().catch(() => ({})), ms: Date.now() - t0 }
}
const step = (id, to, extra = {}) => fetch(`${BASE_URL}/api/admin/orders/${id}/transition`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.idToken}` }, body: JSON.stringify({ to, ...extra }) }).then((r) => r.status)
const upload = async (o, color, who = person()) => {
  const f = new FormData()
  f.set('t', o.accessToken)
  f.set('file', new Blob([tinyPng(200, 300, color)], { type: 'image/png' }), 'r.png')
  return (await fetch(`${BASE_URL}/api/orders/${o.orderId}/receipt`, { method: 'POST', body: f, headers: { 'x-forwarded-for': who.ip } })).status
}
const get = async (id) => (await d.collection('orders').doc(id).get()).data()

await check('the same order sent 3 times at once becomes ONE order; everyone gets the same order back', async () => {
  const before = await count()
  const who = person()
  const all = await Promise.all(Array.from({ length: 3 }, () => place(who, { requestId: 'same-order-key-0123456789' })))
  assert((await count()) - before === 1, `${(await count()) - before} orders were made`)
  assert(all.every((r) => r.status === 201 || r.status === 200) && new Set(all.map((r) => r.json.orderId)).size === 1, JSON.stringify(all.map((r) => [r.status, r.json.orderId ?? r.json.error])))
  const again = await place(who, { requestId: 'same-order-key-0123456789' })
  assert(again.json.orderId === all[0].json.orderId && again.json.accessToken === all[0].json.accessToken, 'a later retry made another')
  const stranger = await place(person(), { requestId: 'same-order-key-0123456789' })
  assert(stranger.json.accessToken !== all[0].json.accessToken, 'another phone got this order')
})

const browser = await chromium.launch()
async function fillCheckout(page, name) {
  await page.goto(`${BASE_URL}/checkout`)
  await page.fill('#name', name)
  await page.getByTestId('phone-input').fill('0123334444')
  await page.waitForTimeout(3300)
  await page.getByTestId('pickup-slot').first().click()
  await page.getByTestId('consent').check()
}

await check('browser: the answer is lost after the order was saved; pressing again (even after a reload) gives the same order', async () => {
  await clearLimits()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(`${BASE_URL}/products`)
  await page.locator('[data-product-id="co-butter"]').getByTestId('quick-add').first().click()
  await fillCheckout(page, 'Lost Answer')
  const before = await count()
  let lost = true
  await page.route('**/api/orders', async (r) => { if (!lost) return r.continue(); await r.fetch(); await r.abort() })
  await page.getByTestId('place-order').click()
  await page.getByRole('alert').filter({ hasText: /again|connection/i }).first().waitFor()
  assert((await count()) - before === 1, 'the first one was not saved: test proves nothing')
  lost = false
  await fillCheckout(page, 'Lost Answer')
  await page.getByTestId('place-order').click()
  await page.waitForURL(/\/order\/SBH-/)
  assert((await count()) - before === 1, `${(await count()) - before} orders were made`)
  await ctx.close()
})

await check('browser: two tabs with the same bag; after ordering in one, the other bag is empty too', async () => {
  await clearLimits()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const a = await ctx.newPage()
  await a.goto(`${BASE_URL}/products`)
  await a.locator('[data-product-id="co-butter"]').getByTestId('quick-add').first().click()
  await a.waitForTimeout(300)
  const b = await ctx.newPage()
  await b.goto(`${BASE_URL}/checkout`)
  await b.locator('#name').waitFor()
  await fillCheckout(a, 'Two Tabs')
  await a.getByTestId('place-order').click()
  await a.waitForURL(/\/order\/SBH-/)
  await b.locator('main').getByText('Your bag is empty').first().waitFor({ timeout: 4000 })
  await ctx.close()
})

await check('browser: a fast double tap on "Place order" makes one order', async () => {
  await clearLimits()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(`${BASE_URL}/products`)
  await page.locator('[data-product-id="co-butter"]').getByTestId('quick-add').first().click()
  await fillCheckout(page, 'Double Tap')
  const before = await count()
  await page.getByTestId('place-order').dblclick()
  await page.waitForURL(/\/order\/SBH-/)
  await page.waitForTimeout(500)
  assert((await count()) - before === 1, `${(await count()) - before} orders were made`)
  await ctx.close()
})

await check('signed-in customer: the bag stays the same after refreshing, follows them to another device, and stays empty once emptied', async () => {
  const u = await createUser('bag@test.local')
  const saved = async () => (await d.collection('carts').doc(u.uid).get()).data()?.items ?? []
  const open = async () => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
    await page.goto(`${BASE_URL}/products`)
    return page
  }
  const signIn = async (page) => {
    await page.getByRole('button', { name: /sign in|account/i }).first().click()
    await page.locator('input[type=email]').fill('bag@test.local')
    await page.locator('input[type=password]').fill(u.password)
    await page.locator('form button[type=submit]').last().click()
    await page.waitForTimeout(2000)
    await page.goto(`${BASE_URL}/products`)
  }
  const inBag = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('sbh_cart_v1') ?? '[]').reduce((n, i) => n + i.qty, 0))
  const a = await open()
  await a.locator('[data-product-id="co-butter"]').getByTestId('quick-add').first().click()
  await signIn(a)
  for (let i = 0; i < 3; i++) { await a.waitForTimeout(1800); await a.reload() }
  await a.waitForTimeout(1800)
  assert((await inBag(a)) === 1, `1 became ${await inBag(a)} after refreshing`)
  assert((await saved()).length === 1, 'not saved to the account')
  const b = await open()
  await signIn(b)
  await b.waitForTimeout(1500)
  assert((await inBag(b)) === 1, `other device has ${await inBag(b)}`)
  await b.locator('[data-product-id="co-butter"]').getByRole('button', { name: /Remove|less/i }).first().click()
  await b.waitForTimeout(1500)
  assert((await inBag(b)) === 0 && (await saved()).length === 0, 'not emptied')
  await a.reload()
  await a.waitForTimeout(1800)
  assert((await inBag(a)) === 0, 'emptied items came back on the first device')
  await a.context().close()
  await b.context().close()
})

await check('a receipt arriving while Sim verifies or cancels never undoes her step (12 tries each)', async () => {
  const bad = []
  for (const to of ['paid', 'cancelled']) for (let i = 0; i < 12; i++) {
    await clearLimits()
    const o = (await place(person())).json
    await step(o.orderId, 'confirmed')
    await Promise.all([upload(o, [i * 9, 90, 90]), sleep(i * 6).then(() => step(o.orderId, to, { cancelReason: 'test' }))])
    const x = await get(o.orderId)
    if (x.status !== to || (to === 'paid' && x.paymentStatus !== 'verified')) bad.push(`${to}: ${x.status}/${x.paymentStatus}`)
    if (x.receiptPath && !(await bucket.file(x.receiptPath).exists())[0]) bad.push('receipt file missing')
  }
  assert(!bad.length, bad.join('; '))
})

await check('two receipts sent at once: one is kept and can be opened', async () => {
  await clearLimits()
  for (let i = 0; i < 6; i++) {
    const o = (await place(person())).json
    await step(o.orderId, 'confirmed')
    await upload(o, [1, 2, 3])
    const s = await Promise.all([upload(o, [200, 0, 0]), upload(o, [0, 200, 0])])
    await sleep(150)
    const x = await get(o.orderId)
    assert(s.every((c) => c === 200) && (await bucket.file(x.receiptPath).exists())[0], `${s} ${x.receiptPath}`)
    const [files] = await bucket.getFiles({ prefix: `private/receipt_${o.orderId}_` })
    assert(files.length === 1, `${files.length} files kept for ${o.orderId}`)
  }
})

await check('Sim and a helper tap the same step at the same moment: done once, one message', async () => {
  await clearLimits()
  const o = (await place(person())).json
  for (const to of ['confirmed', 'paid', 'ready', 'collected']) {
    const s = await Promise.all([step(o.orderId, to), step(o.orderId, to), step(o.orderId, to)])
    assert(s.every((c) => c === 200), `${to}: ${s}`)
  }
  await sleep(500)
  const x = await get(o.orderId)
  assert(x.statusHistory.length === 5, JSON.stringify(x.statusHistory.map((h) => h.status)))
  assert(x.notifications.filter((m) => m.key === 'order_confirmed').length === 1 && x.notifications.length === 2, JSON.stringify(x.notifications.map((m) => m.key)))
})

await check('last piece, two customers: both may order, only one can be confirmed', async () => {
  await clearLimits()
  await d.collection('products').doc('busy-last').set({ name: 'Last piece', category: 'Dairy', inStock: true, managedStock: true, baseUnit: 'pc', stockStatus: 'low', sellUnits: [{ id: 'pc', label: '1 pc', factorMilli: 1000, priceSen: 500, channel: 'both' }] })
  await d.collection('inventory').doc('busy-last').set({ onHandMilli: 1000, reservedMilli: 0 })
  const items = [{ productId: 'busy-last', sellUnitId: 'pc', name: 'x', qty: 1 }]
  const [a, b] = await Promise.all([place(person(), { items }), place(person(), { items })])
  assert(a.status === 201 && b.status === 201, `${a.status} ${b.status} ${a.json.error}`)
  const s = await Promise.all([step(a.json.orderId, 'confirmed'), step(b.json.orderId, 'confirmed')])
  assert(s.sort().join() === '200,409', String(s))
  assert((await d.collection('inventory').doc('busy-last').get()).get('reservedMilli') === 1000, 'held twice')
})

const CROWD = Number(process.env.CROWD || 300)
await check(`${CROWD} customers press Place order at the same second: no crash, no lost or repeated numbers, the rest are asked to wait`, async () => {
  await clearLimits()
  await d.collection('counters').doc('orders').update({ minute: null }) // a new minute
  const before = await count()
  const t0 = Date.now()
  // At most 300 connections: a Mac refuses more at one instant, before the
  // website sees them. CROWD=10000 keeps 300 waiting until all have been.
  const all = []
  await Promise.all(Array.from({ length: Math.min(CROWD, 300) }, async () => {
    while (all.length < CROWD) {
      const slot = all.push(null) - 1
      all[slot] = await place(person()).catch((e) => ({ status: 0, json: { error: String(e.cause?.code ?? e) }, ms: 0 }))
    }
  }))
  const by = {}
  for (const r of all) by[`${r.status} ${r.json.error ?? 'ok'}`] = (by[`${r.status} ${r.json.error ?? 'ok'}`] ?? 0) + 1
  const ms = all.map((r) => r.ms).sort((x, y) => x - y)
  console.log(`      ${Date.now() - t0} ms in all; half answered in ${ms[ms.length >> 1]} ms, slowest ${ms.at(-1)} ms`, by)
  const ok = all.filter((r) => r.status === 201)
  assert(new Set(ok.map((r) => r.json.orderId)).size === ok.length, 'an order number was used twice')
  assert((await count()) - before === ok.length, `${(await count()) - before} saved, ${ok.length} told so`)
  assert(all.every((r) => [201, 429, 503].includes(r.status)), 'some got a crash')
  assert(ok.length === Math.min(CROWD, 60) , `${ok.length} orders taken`)
  assert(all.filter((r) => r.status !== 201).every((r) => /Many people are ordering/.test(r.json.error)), 'unclear message for the rest')
})

await browser.close()
process.exit(summary() > 0 ? 1 : 0)
