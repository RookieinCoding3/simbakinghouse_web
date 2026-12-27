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
/** A card's name opens the product's own page. */
async function openProduct(page, name) {
  await card(page, name).getByRole('link', { name, exact: true }).click()
  await page.waitForURL(/\/products\/[a-z0-9-]+$/)
  await page.getByTestId('product-purchase').waitFor()
}
/** Add from a product page, then open the bag. */
async function addFromProductPage(page) {
  await page.getByTestId('modal-add').click()
  await page.getByRole('status').getByRole('button', { name: 'View bag' }).click()
}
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

  await check(`${tag} home: full-screen photo with a Shop button; four products; map, hours, links; English only; no clutter`, async () => {
    await page.getByTestId('hero-order-now').waitFor()
    assert((await page.locator('h1').count()) === 1, 'one h1')
    await page.getByTestId('hours-badge').filter({ hasText: '6:30 AM to 1:00 PM' }).waitFor()
    await page.getByTestId('product-grid').getByTestId('product-card').first().waitFor()
    const links = await page.getByTestId('how-to-order').locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
    assert(links.length === 3 && links[0].startsWith('https://www.google.com/maps/') && links[1] === '/visit' && links[2].startsWith('https://wa.me/'), links.join('|'))
    const hero = await page.getByTestId('hero').boundingBox()
    const wide = await page.evaluate(() => document.documentElement.clientWidth) // without the scrollbar
    assert(hero.height > 450 && Math.round(hero.width) === wide && hero.y + hero.height < 812 + 100, JSON.stringify(hero))
    assert((await page.getByTestId('hero-order-now').getAttribute('href')) === '/products', 'Shop button')
    assert((await page.getByTestId('product-grid').getByTestId('product-card').count()) <= 4, 'home is a product page again')
    assert(/^https:\/\/www\.google\.com\/maps\/embed/.test(await page.getByTestId('shop-map').locator('iframe').getAttribute('src')), 'map')
    const text = await page.locator('body').innerText()
    for (const gone of ['中文', 'Photo coming soon', 'Product Image', 'Not sure what to buy', 'Ask for price', 'HOT!', 'LIMITED']) assert(!text.includes(gone), `still shows "${gone}"`)
    await noSidewaysScroll(page)
    await page.screenshot({ path: `${SHOTS}/home-${width}.png`, fullPage: true })
  })

  await check(`${tag} the Shop button, search, aisles, a bake and the menu all lead into the shop`, async () => {
    await page.getByTestId('hero-order-now').click()
    await page.waitForURL(/\/products$/)
    await page.getByTestId('product-search').fill('cocoa')
    await card(page, 'Cocoa powder').waitFor()
    await page.getByTestId('product-search').fill('')
    const tab = page.getByTestId('category-tab').last()
    await tab.click()
    assert((await tab.getAttribute('aria-selected')) === 'true', 'aisle tab not chosen')
    await page.goto(`${BASE_URL}/bake/cakes`)
    await page.getByTestId('bake-products').getByText('Red Velvet Cake Premix').waitFor()
    await page.getByRole('heading', { name: 'Goes well with' }).waitFor()
    await noSidewaysScroll(page)
    await page.screenshot({ path: `${SHOTS}/bake-${width}.png`, fullPage: true })
    if (width < 800) {
      await page.getByTestId('menu-button').click()
      const menu = page.getByTestId('site-menu')
      for (const name of ['Your orders', 'Visit & pickup', 'About Sim Baking House', 'Cakes']) await menu.getByRole('link', { name, exact: true }).waitFor()
      await page.keyboard.press('Escape')
      assert(!(await menu.isVisible()), 'Escape does not close the menu')
      await page.getByTestId('menu-button').click()
      await menu.getByRole('link', { name: /^Dairy Products/ }).or(menu.getByRole('link', { name: /^Butter & cream/ })).first().click()
      await page.waitForURL(/\/category\//)
      assert(!(await menu.isVisible()), 'menu still open on the next page')
    } else {
      assert(!(await page.getByTestId('menu-button').isVisible()), 'menu button on a wide screen')
      assert((await page.locator('header nav ul a').count()) >= 3, 'no links in the header')
    }
    await page.goto(`${BASE_URL}/products`)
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

  await check(`${tag} aisles filter the list; the search box stays on screen`, async () => {
    await page.getByTestId('category-tab').filter({ hasText: 'Dairy' }).click()
    const names = await page.getByTestId('product-card').locator('h3').allInnerTexts()
    assert(names.length >= 1 && names.every((n) => /Butter/.test(n)), names.join('|'))
    await page.getByTestId('category-tab').filter({ hasText: /^All$/ }).click()
    const far = await page.evaluate(() => (window.scrollTo(0, 500), window.scrollY))
    await sleep(300)
    const box = await page.getByTestId('product-search').boundingBox()
    const header = await page.locator('header').boundingBox()
    assert(box.y >= header.y + header.height && box.y < 200, `search box at ${box.y} after scrolling ${far}`)
    await page.evaluate(() => window.scrollTo(0, 0))
  })

  await check(`${tag} chilled: tag on the card, notice in the product, cart, checkout and order page (text from settings)`, async () => {
    await card(page, 'Butter 250g').getByTestId('chilled-tag').waitFor()
    await openProduct(page, 'Butter 250g')
    const notice = page.getByTestId('product-purchase').getByTestId('chilled-notice')
    await notice.waitFor()
    assert((await notice.innerText()).includes(CHILLED), await notice.innerText())
    await addFromProductPage(page)
    await drawer(page).getByTestId('chilled-notice').waitFor()
    assert((await drawer(page).getByTestId('chilled-notice').innerText()).includes(CHILLED), 'cart notice text')
    assert(/DuitNow QR/.test(await page.getByTestId('cart-how').innerText()), 'cart how-it-works line')
    await drawer(page).getByRole('button', { name: 'Order now' }).click()
    await page.waitForURL(/\/checkout/)
    await page.locator('main').getByTestId('chilled-notice').waitFor()
    if (width === 375) {
      await placeOrder(page, '012-345 6789')
      await page.getByText('Waiting for Sim to confirm').waitFor()
      assert(/RM\s?12\.90/.test(await page.getByTestId('order-total').innerText()), 'order total')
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
    await openProduct(page, 'Butter 250g')
    await addFromProductPage(page)
    await drawer(page).getByTestId('mixmatch-prompt').waitFor()
    assert((await drawer(page).getByTestId('mixmatch-prompt').innerText()).includes('Add 1 more item(s) to get 2 for RM20!'), 'bundle prompt')
    assert(/RM 7\.10 more/.test(await drawer(page).getByTestId('threshold-prompt').innerText()), await drawer(page).getByTestId('threshold-prompt').innerText())
    await drawer(page).getByRole('button', { name: 'Close cart' }).click()
    await page.goto(`${BASE_URL}/products`)
    await card(page, 'Cocoa powder').getByTestId('quick-add').click()
    await page.getByTestId('header-bag').click()
    // 12.90 + 8.91 = 21.81 -> bundle 20.00 (1.81 off) -> spend >= 20: 2.00 off -> 18.00
    await drawer(page).getByTestId('cart-total').waitFor()
    assert(/RM 18\.00/.test(await drawer(page).getByTestId('cart-total').innerText()), await drawer(page).getByTestId('cart-total').innerText())
    const lines = await drawer(page).getByTestId('cart-discount').allInnerTexts()
    assert(lines.length === 3 && lines.join('|').includes('−RM 2.00'), lines.join('|'))
    await page.screenshot({ path: `${SHOTS}/cart-sales-${width}.png` })
    await drawer(page).getByRole('button', { name: 'Order now' }).click()
    await page.waitForURL(/\/checkout/)
    assert(/RM 18\.00/.test(await page.getByTestId('checkout-total').innerText()), 'checkout total')
    // Its own number: this suite already ordered from 012-345 6789 (rate limit).
    await placeOrder(page, width === 375 ? '013-555 0101' : '013-555 0202')
    await page.getByTestId('order-total').waitFor()
    assert(/RM\s?18\.00/.test(await page.getByTestId('order-total').innerText()), 'order page total = server total')
    await page.context().close()
  })
}

await check('Goes well with: the products Sim chose, in her order, on the product page and in the bag; sold-out ones left out', async () => {
  const page = await newPage(375)
  await page.goto(`${BASE_URL}/products/cocoa-powder`)
  const inOrder = async (box) => {
    const t = await box.innerText()
    const [a, b] = [t.indexOf('French Vanilla'), t.indexOf('Anchor UHT')]
    assert(a > -1 && b > a && !t.includes('Old cake tin'), t)
  }
  await inOrder(page.locator('section', { has: page.getByRole('heading', { name: 'Goes well with' }) }).last())
  const ask = decodeURIComponent(await page.getByRole('link', { name: /Ask on WhatsApp/ }).first().getAttribute('href'))
  assert(ask.includes("I'm looking at Cocoa powder") && ask.includes('/products/cocoa-powder'), ask)
  await page.getByRole('button', { name: 'Add to bag' }).first().click()
  await page.goto(`${BASE_URL}/products`)
  await page.getByRole('button', { name: /bag/i }).first().click()
  const box = page.getByTestId('often-baked-with')
  await box.waitFor()
  await inOrder(box)
  await page.screenshot({ path: `${SHOTS}/goes-well-with.png` })
  await page.context().close()
})

await check('SEO: /location 308 → /visit; sitemap lists products and categories; robots keeps private pages out', async () => {
  const r = await fetch(`${BASE_URL}/location`, { redirect: 'manual' })
  assert(r.status === 308 && r.headers.get('location').endsWith('/visit'), `${r.status} ${r.headers.get('location')}`)
  const sitemap = await (await fetch(`${BASE_URL}/sitemap.xml`)).text()
  assert(/\/products\/[a-z0-9-]+</.test(sitemap) && /\/category\/[a-z0-9-]+</.test(sitemap) && sitemap.includes('/visit<'), sitemap.slice(0, 600))
  assert(!sitemap.includes('/checkout') && !sitemap.includes('/location<'), 'private or moved page in sitemap')
  const robots = await (await fetch(`${BASE_URL}/robots.txt`)).text()
  for (const path of ['/admin', '/api/', '/checkout', '/order/']) assert(robots.includes(`Disallow: ${path}`), `robots: ${path}`)
  assert(sitemap.includes('/bake/cakes<'), 'bake page not in sitemap')
  assert((await fetch(`${BASE_URL}/bake/no-such-bake`)).status === 404, 'unknown bake not 404')
  assert((await fetch(`${BASE_URL}/category/no-such-aisle`)).status === 404, 'unknown category not 404')
})

await check('wrong links: our own page with a way back, and a real 404 for Google (also for a product that is gone)', async () => {
  for (const path of ['/no-such-page', '/a/b/c', '/products/no-such-product', '/bake/no-such-bake', '/admin/no-such-page']) {
    const r = await fetch(`${BASE_URL}${path}`)
    const html = await r.text()
    assert(r.status === 404 && html.includes('find this page') && /name="robots" content="noindex/.test(html), `${path}: ${r.status}`)
  }
  assert((await fetch(`${BASE_URL}/products`)).status === 200, 'shop page')
  for (const width of [375, 1440]) {
    const page = await newPage(width)
    await page.goto(`${BASE_URL}/no-such-page`)
    await page.getByRole('heading', { name: "We can't find this page." }).waitFor()
    assert(/^Page not found/.test(await page.title()), await page.title())
    await noSidewaysScroll(page)
    await sleep(800)
    await page.screenshot({ path: `${SHOTS}/404-${width}.png` })
    await page.getByRole('link', { name: 'Go to the shop' }).click()
    await page.waitForURL(/\/products$/)
    await page.getByTestId('product-card').first().waitFor()
    await page.context().close()
  }
})

await check('SEO: product page has Product + Offer (MYR) + breadcrumbs; /visit has Store with the map pin and FAQPage matching the page', async () => {
  const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])['@graph'] ?? [])
  const shop = await (await fetch(`${BASE_URL}/products`)).text()
  const href = shop.match(/href="(\/products\/[a-z0-9-]+)"/)[1]
  const nodes = jsonLd(await (await fetch(`${BASE_URL}${href}`)).text())
  const product = nodes.find((n) => n['@type'] === 'Product')
  assert(product?.offers?.priceCurrency === 'MYR' && /schema\.org\/(InStock|OutOfStock|LimitedAvailability)/.test(product.offers.availability), JSON.stringify(product))
  assert(nodes.some((n) => n['@type'] === 'BreadcrumbList'), 'breadcrumbs')
  const visitHtml = await (await fetch(`${BASE_URL}/visit`)).text()
  const visit = jsonLd(visitHtml)
  const store = visit.find((n) => [].concat(n['@type']).includes('Store'))
  assert(store?.geo?.latitude === 5.3236612 && store.address.postalCode === '11900', JSON.stringify(store?.geo))
  const faq = visit.find((n) => n['@type'] === 'FAQPage')
  assert(faq?.mainEntity.length >= 6 && faq.mainEntity.some((q) => /kedai bahan kek/.test(q.name)), 'faq')
  for (const q of faq.mainEntity) assert(visitHtml.includes(q.name.replace(/&/g, '&amp;').replace(/'/g, '&#x27;')), `FAQ question not on the page: ${q.name}`)
})

await check('no uncaught page errors', async () => {
  assert(pageErrors.length === 0, pageErrors.join(' | '))
})

await browser.close()
process.exit(summary() ? 1 : 0)
