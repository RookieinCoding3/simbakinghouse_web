// Customer side of Phase 2 in a real browser (WebKit, 390 and 1440): stock
// status on cards and in the modal, sizes, out of stock disabled, unpriced
// products hidden, cart and checkout with sizes. Needs scripts/seed-shop.mjs to have
// run before the build (npm run test:shop does both). Emulator only.
import { mkdirSync } from 'fs'
import { webkit } from 'playwright'
import { BASE_URL, db, check, assert, summary } from './lib/emu.mjs'
import { waitForDoc, sleep } from './lib/phase2.mjs'

const SHOTS = process.env.SHOTS_DIR || '.screenshots/phase2'
mkdirSync(SHOTS, { recursive: true })

const browser = await webkit.launch()
const pageErrors = []

async function openShop(width) {
  const ctx = await browser.newContext(
    width < 800 ? { viewport: { width, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width, height: 900 } }
  )
  // Checkout opens WhatsApp in a new tab: never let a test leave localhost.
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', (e) => {
    if (!/access control checks|Load failed/.test(e.message)) pageErrors.push(`${width}px ${page.url()}: ${e.message}`)
  })
  await page.goto(`${BASE_URL}/products`)
  await page.getByRole('heading', { name: 'Rice flour' }).first().waitFor({ timeout: 20000 })
  return page
}
const card = (page, name) => page.locator('[data-testid=product-card]', { has: page.getByRole('heading', { name, exact: true }) }).first()
/** A card's name opens the product's own page. */
async function openProduct(page, name) {
  await card(page, name).getByRole('link', { name, exact: true }).click()
  await page.waitForURL(/\/products\/[a-z0-9-]+$/)
  await page.getByTestId('product-purchase').waitFor()
}

for (const width of [390, 1440]) {
  const page = await openShop(width)

  await check(`${width}px cards: quiet "A few left" on low managed stock only; no label when in stock or on old products`, async () => {
    assert(!/in stock|a few left/i.test(await card(page, 'Rice flour').innerText()), await card(page, 'Rice flour').innerText())
    assert(/a few left/i.test(await card(page, 'Butter 250g').innerText()), 'butter not low')
    for (const old of ['Cocoa powder']) {
      const t = await card(page, old).innerText()
      assert(!/in stock|low stock|out of stock/i.test(t), `${old} shows a status: ${t}`)
    }
  })

  await check(`${width}px cards: managed "out" and old inStock=false both show the Out of stock overlay`, async () => {
    assert(/out of stock/i.test(await card(page, 'Fondant custom colour').innerText()), 'fondant')
    assert(/out of stock/i.test(await card(page, 'Old cake tin').innerText()), 'old tin')
  })

  await check(`${width}px cards: prices — "from RM 3.50" for sizes, legacy price unchanged; products without a price are not listed`, async () => {
    assert((await card(page, 'Rice flour').innerText()).replace(/\s+/g, ' ').toLowerCase().includes('from rm 3.50'), await card(page, 'Rice flour').innerText())
    assert((await card(page, 'Cocoa powder').innerText()).includes('RM 9.90'), 'cocoa')
    assert((await page.getByRole('heading', { name: 'Cake topper custom' }).count()) === 0, 'unpriced topper listed')
    assert(!(await page.content()).includes('Ask for price'), '"Ask for price" shown')
  })

  await check(`${width}px a draft quick-added on the iPad is not listed`, async () => {
    assert(!(await page.content()).includes('Draft secret item'), 'draft is listed')
  })

  await check(`${width}px the shop never shows stock numbers`, async () => {
    const html = await page.content()
    for (const leak of ['onHandMilli', 'reservedMilli', '12 kg', '2 pc left', '13000', '25 kg bag']) assert(!html.includes(leak), `page contains "${leak}"`)
  })

  await check(`${width}px no sideways scroll on /products`, async () => {
    const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: document.documentElement.clientWidth }))
    assert(r.sw <= r.w + 1, `${r.sw} > ${r.w}`)
    await page.screenshot({ path: `${SHOTS}/shop-products-${width}.png`, fullPage: false })
  })

  await check(`${width}px product page (managed, sizes): online sizes only, wholesale note, status, price follows the size`, async () => {
    await openProduct(page, 'Rice flour')
    const sizes = await page.getByRole('radiogroup', { name: 'Size' }).getByRole('radio').allInnerTexts()
    assert(sizes.join('|') === '1 kg · RM 6.50|500 g pack · RM 3.50', `sizes: ${sizes}`)
    await page.getByText('Bigger sizes in the shop').waitFor()
    assert((await page.getByTestId('stock-status').innerText()).toLowerCase() === 'in stock', 'status')
    await page.getByRole('radio', { name: /500 g pack/ }).click()
    await page.getByText('RM 3.50', { exact: true }).first().waitFor()
    assert((await page.getByRole('radio', { name: /500 g pack/ }).getAttribute('aria-checked')) === 'true', 'tapped size not selected')
    await sleep(400) // let the colour transition finish before the screenshot
    await page.screenshot({ path: `${SHOTS}/shop-product-${width}.png` })
    await page.getByTestId('modal-add').click()
    await page.getByRole('status').filter({ hasText: 'Added' }).waitFor()
  })

  await check(`${width}px product page (managed, out): no Add, says Out of stock`, async () => {
    await page.goto(`${BASE_URL}/products`)
    await openProduct(page, 'Fondant custom colour')
    assert((await page.getByTestId('stock-status').innerText()).trim() === 'Out of stock', 'status')
    assert((await page.getByTestId('modal-add').count()) === 0, 'out-of-stock add shown')
  })

  if (width === 390) {
    await check('390px cart and checkout: sizes shown; order saved with the size and its price', async () => {
      await page.goto(`${BASE_URL}/checkout`)
      await page.getByRole('heading', { name: 'Your order', exact: true }).waitFor()
      await page.getByTestId('checkout-summary').locator('summary').click()
      const summaryText = await page.locator('main').innerText()
      assert(/Rice flour/.test(summaryText) && /500 g pack/.test(summaryText), `no size in checkout: ${summaryText.slice(0, 400)}`)
      await page.screenshot({ path: `${SHOTS}/shop-checkout-390.png`, fullPage: true })
      await page.locator('#name').fill('Shop Test')
      await page.locator('#phone').fill('012-345 6789')
      await page.getByTestId('pickup-slot').first().click()
      await page.getByTestId('consent').check()
      await sleep(3200) // the server refuses forms sent in under 3 s
      await page.getByTestId('place-order').click()
      await page.waitForURL(/\/order\/SBH-/, { timeout: 20000 })
      const orderId = new URL(page.url()).pathname.split('/order/')[1]
      const o = await waitForDoc('orders', orderId, () => true)
      const rice = o.items.find((i) => i.productId === 'shop-rice')
      assert(rice?.sellUnitId === 'g500' && rice.unitPriceSen === 350 && rice.baseQtyMilli === 500, JSON.stringify(rice))
      assert(o.priceToConfirm === false && o.estimatedTotalSen === 350, `priceToConfirm ${o.priceToConfirm} total ${o.estimatedTotalSen}`)
    })
  }
  await page.context().close()
}

await check('no uncaught page errors', async () => {
  assert(pageErrors.length === 0, pageErrors.join(' | '))
})

await browser.close()
process.exit(summary() ? 1 : 0)
