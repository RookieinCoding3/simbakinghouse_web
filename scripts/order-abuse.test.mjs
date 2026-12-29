// Proves the order-abuse protections in app/api/orders actually work,
// against a real local server (see scripts/run-order-abuse-tests.sh) and
// the Firestore emulator — never production. Each assertion hits real
// HTTP, not mocked internals, so this is proof of the deployed behavior,
// not just of the helper functions in isolation.
//
// Run via: npm run test:order-abuse (wraps this with the emulator + server)
import { db } from './lib/emu.mjs'

const BASE_URL = process.env.BASE_URL || 'http://localhost:3100'

let passed = 0
let failed = 0

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function phoneFor(n) {
  return `60${String(100000000 + n)}`
}

async function getToken() {
  const res = await fetch(`${BASE_URL}/api/checkout/token`)
  return res.json()
}

function validOrderBody({ phone, token, productId = 'test-flour-1kg', qty = 1, honeypot = '', priceOverride, items }) {
  const item = { productId, name: 'Whatever the client claims', qty }
  if (priceOverride !== undefined) item.unitPriceSnapshot = priceOverride
  return {
    customerName: 'Test Customer',
    customerPhone: phone,
    fulfilment: 'pickup',
    collectDate: new Date(Date.now() + 8 * 3600_000 + 86400_000).toISOString().slice(0, 10),
    collectTime: '08:00',
    notes: '',
    items: items ?? [item],
    company: honeypot,
    formIssuedAt: token.issuedAt,
    formToken: token.token,
  }
}

async function postOrder(body, extraHeaders = {}) {
  const res = await fetch(`${BASE_URL}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

async function check(name, run) {
  try {
    await run()
    console.log(`PASS  ${name}`)
    passed++
  } catch (e) {
    console.log(`FAIL  ${name}`)
    console.log(`      ${e.message}`)
    failed++
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

// --- Positive controls: a genuine order still works ---

await check('a valid order is accepted and priced from Firestore (RM12.50), not from the client', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status, json } = await postOrder(validOrderBody({ phone: phoneFor(1), token }))
  assert(status === 201, `expected 201, got ${status}: ${JSON.stringify(json)}`)
  assert(json.total === 12.5, `expected RM12.50 from Firestore, got ${json.total}`)
})

await check('a spoofed client-side price (RM0.01) is ignored — real Firestore price is still charged', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status, json } = await postOrder(
    validOrderBody({ phone: phoneFor(2), token, priceOverride: 0.01 })
  )
  assert(status === 201, `expected 201, got ${status}: ${JSON.stringify(json)}`)
  assert(json.total === 12.5, `expected the spoofed 0.01 to be ignored, got ${json.total}`)
})

// --- Server-side validation ---

await check('a non-existent product ID is rejected, not silently priced at 0', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status, json } = await postOrder(
    validOrderBody({ phone: phoneFor(3), token, productId: 'does-not-exist-xyz' })
  )
  assert(status === 400, `expected 400, got ${status}: ${JSON.stringify(json)}`)
})

await check('qty 0 is rejected', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status } = await postOrder(validOrderBody({ phone: phoneFor(4), token, qty: 0 }))
  assert(status === 400, `expected 400, got ${status}`)
})

await check('qty 100 (over MAX_QTY 99) is rejected', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status } = await postOrder(validOrderBody({ phone: phoneFor(5), token, qty: 100 }))
  assert(status === 400, `expected 400, got ${status}`)
})

// --- Products without a price ("Ask for price" is gone): never orderable
// online, even by a crafted request; a spoofed price changes nothing. ---

await check('an unpriced product is refused (409), even with a spoofed client price', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status, json } = await postOrder(
    validOrderBody({ phone: phoneFor(20), token, productId: 'test-ask-price', qty: 2, priceOverride: 999 }),
    { 'x-forwarded-for': '203.0.113.20' }
  )
  assert(status === 409, `expected 409, got ${status}: ${JSON.stringify(json)}`)
  assert(/isn't available online/.test(json.error || '') && json.productId === 'test-ask-price', `unexpected: ${JSON.stringify(json)}`)
})

await check('a mixed cart with an unpriced line is refused as a whole (no order written)', async () => {
  const token = await getToken()
  await sleep(3100)
  const before = (await db().collection('orders').get()).size
  const { status, json } = await postOrder(
    validOrderBody({
      phone: phoneFor(21),
      token,
      items: [
        { productId: 'test-flour-1kg', name: 'x', qty: 2 },
        { productId: 'test-ask-price', name: 'x', qty: 1 },
      ],
    }),
    { 'x-forwarded-for': '203.0.113.21' }
  )
  assert(status === 409, `expected 409, got ${status}: ${JSON.stringify(json)}`)
  assert((await db().collection('orders').get()).size === before, 'an order was written')
})

await check('a priced order: total from Firestore, unpaid, with an order-link token and pickup slot', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status, json } = await postOrder(validOrderBody({ phone: phoneFor(22), token }), {
    'x-forwarded-for': '203.0.113.22',
  })
  assert(status === 201, `expected 201, got ${status}: ${JSON.stringify(json)}`)
  const order = (await db().collection('orders').doc(json.orderId).get()).data()
  assert(order.priceToConfirm === false && order.paymentStatus === 'unpaid', 'stored order flags')
  assert(typeof json.accessToken === 'string' && json.accessToken === order.accessToken, 'access token')
  assert(order.pickupSlot?.start === '08:00', 'pickup slot')
})

for (const [label, productId, n] of [
  ['a fake product ID mixed with a real item', 'does-not-exist-abc', 24],
  ['a soft-deleted product', 'test-deleted', 25],
  ['an inactive product', 'test-inactive', 26],
]) {
  await check(`${label} is still rejected (400)`, async () => {
    const token = await getToken()
    await sleep(3100)
    const { status, json } = await postOrder(
      validOrderBody({
        phone: phoneFor(n),
        token,
        items: [
          { productId: 'test-flour-1kg', name: 'x', qty: 1 },
          { productId, name: 'x', qty: 1 },
        ],
      }),
      { 'x-forwarded-for': `203.0.113.${n}` }
    )
    assert(status === 400, `expected 400, got ${status}: ${JSON.stringify(json)}`)
    assert(/no longer available/.test(json.error || ''), `unexpected error: ${json.error}`)
  })
}

// --- Bot defense ---

await check('a filled honeypot field is rejected', async () => {
  const token = await getToken()
  await sleep(3100)
  const { status, json } = await postOrder(
    validOrderBody({ phone: phoneFor(6), token, honeypot: 'http://spam.example' })
  )
  assert(status === 400, `expected 400, got ${status}: ${JSON.stringify(json)}`)
})

await check('submitting under 3 seconds after the form token was issued is rejected', async () => {
  const token = await getToken() // deliberately NOT aged
  const { status, json } = await postOrder(validOrderBody({ phone: phoneFor(7), token }))
  assert(status === 400, `expected 400, got ${status}: ${JSON.stringify(json)}`)
})

await check('a missing/forged form token is rejected', async () => {
  const { status } = await postOrder(
    validOrderBody({ phone: phoneFor(8), token: { issuedAt: Date.now() - 10_000, token: 'forged' } })
  )
  assert(status === 400, `expected 400, got ${status}`)
})

// --- Rate limiting: per-phone (3/hour) ---

await check('20 rapid orders from the SAME phone: exactly 3 succeed, the rest are blocked (429)', async () => {
  const phone = phoneFor(9)
  const tokens = await Promise.all(Array.from({ length: 20 }, () => getToken()))
  await sleep(3100)
  const results = await Promise.all(tokens.map((token) => postOrder(validOrderBody({ phone, token }))))
  const ok = results.filter((r) => r.status === 201).length
  const blocked = results.filter((r) => r.status === 429).length
  // A request that loses a race with the others for the shared counters is
  // retried, and if it still can't get through it is answered 503 + Retry-After
  // with the same "try again" wording: blocked either way, never a 500.
  const busy = results.filter((r) => r.status === 503).length
  for (const r of results) {
    if (r.status !== 201 && r.status !== 429 && r.status !== 503) console.log(`      unexpected response: ${r.status} ${JSON.stringify(r.json)}`)
  }
  assert(ok === 3, `expected exactly 3 orders to succeed (phone limit is 3/hour), got ${ok}`)
  assert(blocked + busy === 17, `expected the remaining 17 to be 429 (or 503 busy), got 429 x${blocked}, 503 x${busy}`)
  assert(
    results.every((r) => r.status === 201 || ((r.status === 429 || r.status === 503) && /Too many orders|Many people are ordering/.test(r.json.error || ''))),
    'every blocked response should carry a clear retry message'
  )
})

// --- Rate limiting: per-IP (10/hour), isolated from the phone limit by
// using a different phone for every request ---

await check('11 rapid orders from 11 DIFFERENT phones but the SAME IP: exactly 10 succeed, 1 is blocked', async () => {
  const sharedIp = '203.0.113.50'
  const tokens = await Promise.all(Array.from({ length: 11 }, () => getToken()))
  await sleep(3100)
  const results = await Promise.all(
    tokens.map((token, i) =>
      postOrder(validOrderBody({ phone: phoneFor(100 + i), token }), { 'x-forwarded-for': sharedIp })
    )
  )
  const ok = results.filter((r) => r.status === 201).length
  const blocked = results.filter((r) => r.status === 429).length
  for (const r of results) {
    if (r.status !== 201 && r.status !== 429) console.log(`      unexpected response: ${r.status} ${JSON.stringify(r.json)}`)
  }
  assert(results.every((r) => r.status !== 500), 'a request got a generic 500')
  assert(ok === 10, `expected exactly 10 orders to succeed (IP limit is 10/hour), got ${ok}`)
  assert(blocked === 1, `expected exactly 1 to be blocked, got ${blocked}`)
})

// --- Contention: many orders at the same instant fight over the same
// counter docs. Nobody may get a generic 500; exactly the allowed orders are
// created; the counters match the orders (nothing double-counted or leaked).

await check('40 simultaneous orders from one phone: no 500s, 503s carry Retry-After, exactly 3 orders, counters = 3', async () => {
  const phone = phoneFor(300)
  const tokens = await Promise.all(Array.from({ length: 40 }, () => getToken()))
  await sleep(3100)
  const results = await Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(`${BASE_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.99' },
        body: JSON.stringify(validOrderBody({ phone, token })),
      })
      return { status: res.status, retryAfter: res.headers.get('retry-after'), json: await res.json().catch(() => ({})) }
    })
  )
  const tally = results.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {})
  console.log(`      statuses: ${JSON.stringify(tally)}`)
  assert(results.every((r) => [201, 429, 503].includes(r.status)), `unexpected: ${JSON.stringify(results.filter((r) => ![201, 429, 503].includes(r.status)))}`)
  for (const r of results.filter((x) => x.status === 503)) {
    assert(r.retryAfter === '60' && /Many people are ordering right now.*about 1 minute/.test(r.json.error), `503 without Retry-After/wording: ${JSON.stringify(r)}`)
  }
  assert(tally[201] === 3, `expected exactly 3 orders accepted, got ${tally[201]}`)
  const orders = await db().collection('orders').where('customerPhone', '==', phone).get()
  assert(orders.size === 3, `expected exactly 3 orders written, found ${orders.size}`)
  const counter = (await db().collection('rateLimits').doc(`phone_${phone}`).get()).data()
  assert(counter?.hour?.count === 3 && counter?.day?.count === 3, `phone counter ${JSON.stringify(counter)} (should equal the 3 orders)`)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
