// Production-only switches, in a build made with VERCEL_ENV=production:
//   EXPECT=on  (ALLOW_PROD_MOCK=true): TEST MODE banner on shop + admin,
//              sticky header sits below it, checkout completes with the
//              on-page code (PHONE_VERIFICATION=required).
//   EXPECT=off (no ALLOW_PROD_MOCK): no banner; asking for a code fails
//              closed (503), so no order can be placed.
// Run: npm run test:prod-mode (does both). Emulators only.
import { chromium } from 'playwright'
import fs from 'fs'
import { BASE_URL, check, assert, summary } from './lib/emu.mjs'

const ON = process.env.EXPECT === 'on'
const OUT = '.screenshots/prod-mode'
fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })).newPage()

await check(`banner ${ON ? 'shown' : 'absent'} on the shop and the admin`, async () => {
  for (const path of ['/', '/products', '/admin/login']) {
    await page.goto(`${BASE_URL}${path}`)
    await page.waitForLoadState('domcontentloaded')
    const n = await page.getByTestId('test-mode-banner').count()
    assert(n === (ON ? 1 : 0), `${path}: ${n} banners`)
    if (ON) assert((await page.getByTestId('test-mode-banner').innerText()).toUpperCase().includes('TEST MODE — WHATSAPP NOTIFICATIONS DISABLED'), 'banner text')
  }
})

if (ON) {
  await check('sticky header and shop toolbar sit below the banner (nothing hidden)', async () => {
    await page.goto(`${BASE_URL}/products`)
    await page.getByTestId('shop-toolbar').waitFor()
    await page.evaluate(() => window.scrollTo(0, 600))
    await page.waitForTimeout(300)
    const banner = await page.getByTestId('test-mode-banner').boundingBox()
    const header = await page.locator('header').boundingBox()
    const bar = await page.getByTestId('shop-toolbar').boundingBox()
    assert(Math.round(banner.y) === 0 && Math.round(header.y) === Math.round(banner.height), `header at ${header.y}, banner ${banner.height}`)
    assert(Math.round(bar.y) === Math.round(banner.height + header.height), `toolbar at ${bar.y}`)
    await page.screenshot({ path: `${OUT}/shop-test-mode.png` })
  })
}

await check(ON ? 'checkout works end to end with the on-page code' : 'checkout fails closed: no code can be sent, no order', async () => {
  await page.goto(`${BASE_URL}/products`)
  await page.getByTestId('quick-add').first().click()
  await page.goto(`${BASE_URL}/checkout`)
  await page.fill('#name', 'Prod Mode')
  await page.fill('#phone', '012-345 6789')
  await page.getByTestId('send-code').click()
  if (ON) {
    const code = (await page.getByTestId('dev-code').locator('strong').innerText()).trim()
    await page.getByTestId('otp-input').fill(code)
    await page.getByTestId('verified').waitFor()
    await page.getByTestId('pickup-slot').first().click()
    await page.getByTestId('consent').check()
    await page.waitForTimeout(3200)
    await page.getByTestId('place-order').click()
    await page.waitForURL(/\/order\/SBH-\d+\?t=/, { timeout: 20000 })
    await page.getByText('Waiting for Sim to confirm').waitFor()
    await page.screenshot({ path: `${OUT}/order-test-mode.png` })
  } else {
    await page.getByText(/can't send verification codes right now/).waitFor()
    assert(await page.getByTestId('place-order').isDisabled(), 'Place order enabled without verification')
    const res = await fetch(`${BASE_URL}/api/verify/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: '0198765432' }) })
    assert(res.status === 503, `send: ${res.status}`)
  }
})

await browser.close()
process.exit(summary() > 0 ? 1 : 0)
