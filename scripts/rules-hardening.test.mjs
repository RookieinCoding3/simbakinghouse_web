// Both Firestore rule files (production and the one with the iPad app) and
// the Storage rules, attacked the same way. Emulators only (npm run test:rules).
import { readFileSync } from 'fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { deleteDoc, deleteField, doc, getDoc, getDocs, collection, setDoc, updateDoc } from 'firebase/firestore'
import { ref, uploadBytes, getBytes } from 'firebase/storage'

let passed = 0
let failed = 0
async function check(name, ok, run) {
  try {
    await (ok ? assertSucceeds(run()) : assertFails(run()))
    console.log(`PASS  ${name}`)
    passed++
  } catch (e) {
    console.log(`FAIL  ${name}\n      ${String(e.message || e).split('\n')[0]}`)
    failed++
  }
}
const [fsHost, fsPort] = process.env.FIRESTORE_EMULATOR_HOST.split(':')
const [stHost, stPort] = process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':')
const item = { productId: 'p1', name: 'Bread flour 1kg', imageUrl: 'https://x/y.jpg', unitPrice: 6.5, qty: 2, sellUnitId: 'kg1', sellUnitLabel: '1 kg', chilled: false }

for (const file of ['firestore.production.rules', 'firestore.rules']) {
  const production = file.includes('production')
  const env = await initializeTestEnvironment({
    projectId: 'demo-sbh-rules-test',
    firestore: { rules: readFileSync(file, 'utf8'), host: fsHost, port: Number(fsPort) },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: stHost, port: Number(stPort) },
  })
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore()
    const order = { orderId: 'SBH-0001', status: 'new', accessToken: 'secret', customerPhone: '60123456789', items: [], estimatedTotal: 10, paymentStatus: 'unpaid' }
    await setDoc(doc(d, 'admins', 'boss'), {})
    await setDoc(doc(d, 'orders', 'free'), order)
    await setDoc(doc(d, 'orders', 'held'), { ...order, inv: { state: 'reserved' } })
    await setDoc(doc(d, 'settings', 'shop'), { whatsappNumber: '60123456789' })
    await setDoc(doc(d, 'settings', 'promotions'), { promos: [] })
    await setDoc(doc(d, 'pushSubscriptions', 'x'), { endpoint: 'e' })
  })
  const boss = env.authenticatedContext('boss')
  const [a, me, anon] = [boss.firestore(), env.authenticatedContext('me').firestore(), env.unauthenticatedContext().firestore()]
  const ipad = (role) => env.authenticatedContext(`ipad-${role}`, { role }).firestore()
  const t = (s) => `${file}: ${s}`

  await check(t('admin reads orders'), true, () => getDocs(collection(a, 'orders')))
  await check(t('admin sets the handling fields of an order'), true, () => updateDoc(doc(a, 'orders', 'free'), { status: 'confirmed', confirmedTotal: 10, updatedAt: 'now' }))
  for (const [k, v] of Object.entries({ accessToken: 'mine', customerPhone: '60999999999', items: [item], estimatedTotal: 1, paymentStatus: 'verified', receiptPath: 'x', stock: {} })) {
    await check(t(`admin's browser can't change an order's ${k}`), false, () => updateDoc(doc(a, 'orders', 'free'), { [k]: v }))
  }
  await check(t("can't remove an order's access link"), false, () => updateDoc(doc(a, 'orders', 'free'), { accessToken: deleteField() }))
  await check(t('no order created or deleted from a browser'), false, () => setDoc(doc(a, 'orders', 'new'), { status: 'new' }))
  await check(t('no order deleted from a browser'), false, () => deleteDoc(doc(a, 'orders', 'free')))
  await check(t('status of an order holding stock'), !production, () => updateDoc(doc(a, 'orders', 'held'), { status: 'cancelled' }))

  await check(t('admin saves shop settings'), true, () => setDoc(doc(a, 'settings', 'shop'), { duitNowQrPath: 'private/duitnow-qr', whatsappNumber: '60123456780' }, { merge: true }))
  await check(t('settings can’t point the payment QR elsewhere'), false, () => setDoc(doc(a, 'settings', 'shop'), { duitNowQrPath: 'product/fake.png' }, { merge: true }))
  await check(t('settings can’t point the payment QR up a folder'), false, () => setDoc(doc(a, 'settings', 'shop'), { duitNowQrPath: 'private/../product/x' }, { merge: true }))
  await check(t('sale events not written from a browser'), false, () => setDoc(doc(a, 'settings', 'promotions'), { promos: [] }))
  await check(t('shop settings can’t be deleted'), false, () => deleteDoc(doc(a, 'settings', 'shop')))
  await check(t('anyone reads shop settings'), true, () => getDoc(doc(anon, 'settings', 'shop')))
  await check(t('customer can’t write settings'), false, () => setDoc(doc(me, 'settings', 'shop'), { whatsappNumber: '1' }, { merge: true }))

  const cart = (over = {}, items = [item]) => setDoc(doc(me, 'carts', 'me'), { items, updatedAt: Date.now(), ...over })
  await check(t('a full 100-line cart saves'), true, () => cart({}, Array(100).fill(item)))
  await check(t('101 lines refused'), false, () => cart({}, Array(101).fill(item)))
  await check(t('extra data in a cart refused'), false, () => cart({ junk: 'x' }))
  await check(t('own cart reads back'), true, () => getDoc(doc(me, 'carts', 'me')))

  for (const [who, d] of [['admin', a], ['customer', me], ['visitor', anon]]) {
    await check(t(`${who} can't read alert devices`), false, () => getDoc(doc(d, 'pushSubscriptions', 'x')))
    await check(t(`${who} can't add an alert device`), false, () => setDoc(doc(d, 'pushSubscriptions', 'y'), { endpoint: 'e' }))
  }
  // Production must not honour iPad roles until that app goes live.
  for (const role of ['staff', 'owner', 'admin']) {
    await check(t(`iPad ${role} records a delivery`), !production, () => setDoc(doc(ipad(role), 'receipts', `r-${role}`), { userId: `ipad-${role}` }))
    await check(t(`iPad ${role} reads orders`), !production && role !== 'staff', () => getDocs(collection(ipad(role), 'orders')))
  }
  await check(t('iPad owner records its hold on an order'), !production, () => updateDoc(doc(ipad('owner'), 'orders', 'held'), { inv: { state: 'released' }, status: 'cancelled', cancelReason: 'x', declined: true, updatedAt: 'now' }))

  if (production) {
    const up = (ctx, path, type, size = 10) => uploadBytes(ref(ctx.storage(), path), new Uint8Array(size), { contentType: type })
    const [cust, out] = [env.authenticatedContext('me'), env.unauthenticatedContext()]
    await check('storage: admin uploads the payment QR', true, () => up(boss, 'private/duitnow-qr', 'image/png'))
    await check('storage: admin uploads a product photo', true, () => up(boss, 'product/a.jpg', 'image/jpeg'))
    await check('storage: SVG refused', false, () => up(boss, 'product/a.svg', 'image/svg+xml'))
    await check('storage: web page refused', false, () => up(boss, 'product/a.html', 'text/html'))
    await check('storage: over 5 MB refused', false, () => up(boss, 'product/big.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1))
    await check("storage: customer can't replace the payment QR", false, () => up(cust, 'private/duitnow-qr', 'image/png'))
    await check("storage: visitor can't upload", false, () => up(out, 'product/x.jpg', 'image/jpeg'))
    await check("storage: customer can't read the private folder", false, () => getBytes(ref(cust.storage(), 'private/duitnow-qr')))
    await check("storage: admin can't write outside the known folders", false, () => up(boss, 'receipts/x.png', 'image/png'))
  }
  await env.cleanup()
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
