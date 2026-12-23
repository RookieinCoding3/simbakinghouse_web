// Storefront in a real browser (WebKit) at 375 px and 1440 px, English only:
// home (hero, best sellers, how to order), live search (English, Chinese
// product names, codes, typos, IME composition), the no-results WhatsApp
// fallback, chilled notices (card, product, cart, checkout, order), the
// phone-only sticky cart bar, and sale events priced the same in the cart
// and by the server. Needs scripts/seed-shop.mjs before the build
// (npm run test:storefront does both). Emulator only.
import { mkdirSync } from 'fs'
import { webkit } from 'playwright'
import { BASE_URL, check, assert, summary } from './lib/emu.mjs'
import { sleep } from './lib/phase2.mjs'

const SHOTS = process.env.SHOTS_DIR || '.screenshots/storefront'
mkdirSync(SHOTS, { recursive: true })
const WA = '60123456789'
const CHILLED = 'TEST chilled notice: keep it cold.'

const browser = await webkit.launch()
const pageErrors = []

async function newPage(width) {
  const ctx = await browser.newContext(
    width < 800 ? { viewport: { width, height: 812 }, isMobile: true, hasTouch: true } : { viewport: { width, height: 900 } },
  )
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', (e) => {
    if (!/access control checks|Load failed/.test(e.message)) pageErrors.push(`${width}px ${page.url()}: ${e.message}`)
  })
  return page
}

async function noSidewaysScroll(page) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: document.documentElement.clientWidth }))
  assert(r.sw <= r.w + 1, `sideways scroll: ${r.sw} > ${r.w}`)
}
const card = (page, name) => page.locator('[data-testid=product-card]', { has: page.getByRole('heading', { name, exact: true }) }).first()
const drawer = (page) => page.locator('.fixed.inset-0.z-\\[100\\]')

/** Name, phone, first slot, agree, wait out the 3-second bot check, place. */
async function placeOrder(page, phone) {
  await page.locator('#name').fill('Store Test')
  await page.locator('#phone').fill(phone)
  await page.getByTestId('pickup-slot').first().click()
  await page.getByTestId('consent').check()
  await sleep(3200)
  await page.getByTestId('place-order').click()
  await page.waitForURL(/\/order\/SBH-\d+\?t=/, { timeout: 20000 })
}

for (const width of [375, 1440]) {
  const tag = `${width}px`
  const page = await newPage(width)
  await page.goto(`${BASE_URL}/`)
  await page.getByTestId('hero').waitFor({ timeout: 20000 })

  await check(`${tag} home: hero with Order now and hours; best sellers; how to order; English only`, async () => {
    await page.getByTestId('hero-order-now').waitFor()
    await page.getByTestId('hours-badge').filter({ hasText: '6:30 AM – 1:00 PM' }).waitFor()
    await page.getByTestId('best-sellers').getByTestId('product-card').first().waitFor()
    assert((await page.getByTestId('how-to-order').locator('li').count()) === 3, 'how to order steps')
    const text = await page.locator('body').innerText()
    for (const gone of ['中文', 'Photo coming soon', 'Not sure what to buy', 'Ask for price']) assert(!text.includes(gone), `still shows "${gone}"`)
    await noSidewaysScroll(page)
    await page.screenshot({ path: `${SHOTS}/home-${width}.png`, fullPage: true })
  })

  await check(`${tag} live search: English, Chinese product name, code and typos`, async () => {
    await page.goto(`${BASE_URL}/products`)
    const search = page.getByTestId('product-search')
    await page.getByTestId('product-grid').waitFor()
    await sleep(500) // typed before hydration would be lost
    const names = async () => page.getByTestId('product-card').locator('h3').allInnerTexts()
    // Type, then poll the list for up to 3 s (filtering is instant, the page may still be settling).
    const expectAfter = async (q, ok, what) => {
      await search.fill(q)
      for (let i = 0; i < 30; i++) {
        if (ok(await names())) return
        await sleep(100)
      }
      throw new Error(`${what} ("${q}"): ${(await names()).join('|')}`)
    }
    await expectAfter('rice', (n) => n.includes('Rice flour') && !n.includes('Cocoa powder'), 'English')
    await expectAfter('可可', (n) => n.join('|') === 'Cocoa powder', 'Chinese name')
    await expectAfter('ryce flor', (n) => n.includes('Rice flour'), 'typos')
    await expectAfter('f00011', (n) => n.join('|') === 'Rice flour', 'code')
    await search.fill('')
  })

  await check(`${tag} no results: WhatsApp fallback with the search in the message`, async () => {
    await page.getByTestId('product-search').fill('unicorn sprinkles')
    await page.getByTestId('search-none').waitFor()
    const href = await page.getByTestId('search-ask-sim').getAttribute('href')
    assert(href.startsWith(`https://wa.me/${WA}?text=`) && decodeURIComponent(href).includes('unicorn sprinkles'), href)
    await page.getByTestId('product-search').fill('')
  })

  await check(`${tag} category tabs filter the list; sticky toolbar`, async () => {
    await page.getByTestId('category-tab').filter({ hasText: 'Dairy' }).click()
    const names = await page.getByTestId('product-card').locator('h3').allInnerTexts()
    assert(names.length >= 1 && names.every((n) => /Butter/.test(n)), names.join('|'))
    await page.getByTestId('category-tab').filter({ hasText: /^All$/ }).click()
    const pos = await page.getByTestId('shop-toolbar').evaluate((el) => getComputedStyle(el).position)
    assert(pos === 'sticky', `toolbar position ${pos}`)
  })

  await check(`${tag} chilled: tag on the card, notice in the product, cart, checkout and order page (text from settings)`, async () => {
    await card(page, 'Butter 250g').getByTestId('chilled-tag').waitFor()
    await card(page, 'Butter 250g').getByRole('button', { name: /details/ }).click()
    const notice = page.getByTestId('product-modal').getByTestId('chilled-notice')
    await notice.waitFor()
    assert((await notice.innerText()).includes(CHILLED), await notice.innerText())
    await page.getByTestId('modal-add').click()
    await drawer(page).getByTestId('chilled-notice').waitFor()
    assert((await drawer(page).getByTestId('chilled-notice').innerText()).includes(CHILLED), 'cart notice text')
    assert(/DuitNow QR/.test(await page.getByTestId('cart-how').innerText()), 'cart how-it-works line')
    await drawer(page).getByRole('button', { name: 'Checkout' }).click()
    await page.waitForURL(/\/checkout/)
    await page.locator('main').getByTestId('chilled-notice').waitFor()
    if (width === 375) {
      await placeOrder(page, '012-345 6789')
      await page.getByTestId('pay-block').waitFor()
      assert(/RM\s?12\.90/.test(await page.getByTestId('pay-total').innerText()), 'total to pay')
      await noSidewaysScroll(page)
      await page.screenshot({ path: `${SHOTS}/order-${width}.png`, fullPage: true })
    }
  })

  if (width < 800) {
    await check(`${tag} sticky cart bar: count + subtotal + checkout; never covers content`, async () => {
      await page.goto(`${BASE_URL}/products`)
      const bar = page.getByTestId('mobile-cart-bar')
      if (!(await bar.isVisible().catch(() => false))) {
        await card(page, 'Cocoa powder').getByTestId('quick-add').click()
      }
      await bar.waitFor()
      const text = await bar.innerText()
      assert(/RM\s*\d+\.\d\d/.test(text) && /\d+ items?/.test(text), text)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await sleep(300)
      const barTop = (await bar.boundingBox()).y
      const lastLine = await page.locator('footer a').last().boundingBox()
      assert(lastLine.y + lastLine.height <= barTop + 1, `footer covered: ${lastLine.y + lastLine.height} > ${barTop}`)
      await noSidewaysScroll(page)
      await page.getByTestId('mobile-cart-checkout').click()
      await page.waitForURL(/\/checkout/)
      assert((await page.getByTestId('mobile-cart-bar').count()) === 0, 'bar shown on checkout')
    })
  } else {
    await check(`${tag} no sticky cart bar on desktop`, async () => {
      await page.goto(`${BASE_URL}/products`)
      await page.getByTestId('product-search').waitFor()
      assert(!(await page.getByTestId('mobile-cart-bar').isVisible().catch(() => false)), 'bar visible on desktop')
    })
  }
  await page.context().close()
}

for (const width of [375, 1440]) {
  await check(`${width}px sale events: badge + sale price on the card; cart shows bundle and spend discounts; the server charges the same`, async () => {
    const page = await newPage(width)
    await page.goto(`${BASE_URL}/products`)
    await card(page, 'Cocoa powder').getByTestId('promo-badge').waitFor({ timeout: 20000 })
    assert((await card(page, 'Cocoa powder').getByTestId('promo-badge').innerText()).trim() === 'CLEARANCE', 'badge text')
    assert(/RM\s?8\.91/.test(await card(page, 'Cocoa powder').getByTestId('sale-price').innerText()), 'sale price 10% off 9.90')
    assert((await card(page, 'Rice flour').getByTestId('promo-badge').count()) === 0, 'ended sale not shown')
    // Butter only: the bundle prompt and the "almost there" nudge.
    await card(page, 'Butter 250g').getByRole('button', { name: /details/ }).click()
    await page.getByTestId('modal-add').click()
    await drawer(page).getByTestId('mixmatch-prompt').waitFor()
    assert((await drawer(page).getByTestId('mixmatch-prompt').innerText()).includes('Add 1 more item(s) to get 2 for RM20!'), 'bundle prompt')
    assert(/RM 7\.10 more/.test(await drawer(page).getByTestId('threshold-prompt').innerText()), await drawer(page).getByTestId('threshold-prompt').innerText())
    await drawer(page).getByRole('button', { name: 'Close cart' }).click()
    await card(page, 'Cocoa powder').getByTestId('quick-add').click()
    await page.locator('header').getByRole('button', { name: /Cart/ }).click()
    // 12.90 + 8.91 = 21.81 -> bundle 20.00 (1.81 off) -> spend >= 20: 2.00 off -> 18.00
    await drawer(page).getByTestId('cart-total').waitFor()
    assert(/RM 18\.00/.test(await drawer(page).getByTestId('cart-total').innerText()), await drawer(page).getByTestId('cart-total').innerText())
    const lines = await drawer(page).getByTestId('cart-discount').allInnerTexts()
    assert(lines.length === 3 && lines.join('|').includes('−RM 2.00'), lines.join('|'))
    await page.screenshot({ path: `${SHOTS}/cart-sales-${width}.png` })
    await drawer(page).getByRole('button', { name: 'Checkout' }).click()
    await page.waitForURL(/\/checkout/)
    assert(/RM 18\.00/.test(await page.getByTestId('checkout-total').innerText()), 'checkout total')
    // Its own number: this suite already ordered from 012-345 6789 (rate limit).
    await placeOrder(page, width === 375 ? '013-555 0101' : '013-555 0202')
    await page.getByTestId('pay-total').waitFor()
    assert(/RM\s?18\.00/.test(await page.getByTestId('pay-total').innerText()), 'order page total = server total')
    await page.context().close()
  })
}

await check('no uncaught page errors', async () => {
  assert(pageErrors.length === 0, pageErrors.join(' | '))
})

await browser.close()
process.exit(summary() ? 1 : 0)
