# Progress

Updated 26 Dec 2026.

## The order flow (the rule everything else follows)

1. Customer browses, orders and checks out. Nothing to pay yet.
2. Sim gets an alert on her phone/iPad and taps **Confirm order** (this holds the stock).
3. Customer is asked to pay: DuitNow QR on the order page, then uploads the receipt.
4. Sim gets a receipt alert, checks it, taps **Verify payment**, and packs.
5. **Mark ready** puts the pickup QR on the customer's order page.
6. The shop scans that QR and the order is marked collected by itself.

Steps 2, 4, 5 and a cancel each send the customer a WhatsApp message. If one
doesn't go out, the admin says so and has a *Send … myself* button.

Not paid? Today shows how long ago the customer was asked, with **Remind to
pay** (at most once an hour). Every morning about 6 am (`/api/cron/morning`)
Sim gets one summary alert, and an order that was confirmed but never paid is
closed one full day after its pickup day, letting go of its stock. Orders not
confirmed yet, or with a receipt, are never closed by themselves.

Cancelling because something ran out: tick the item, and the shop stops
selling it (a counted item is named instead, so its count can be corrected).

A customer who leaves the order page gets back to it from the strip under
the header, or **Your orders** (footer, or the person icon). No account: the
links are kept in their own browser.

Courier collection is hidden for now: `COURIER_PICKUP_ON` in
`lib/server/orderTypes.ts` (put the Terms sentence back with it).

## The shop front

- **Home is a shop window, not a product list.** One full-screen photo with a Shop button, three bakes (`BakeTiles`), four products (`homePicks`: offers, then real favourites, then one premix per bake; photo and stock required), Sim's story, then the map, address and hours (`VisitUs`). Every product lives on `/products`.
- **Few words.** Product details and pickup sit behind a closed line; an aisle's description sits under its products; checkout names only the next missing thing.
- **Phone, iPad and laptop are each laid out.** From 1024px the aisles are a column on the left, and the product page's buy box stays in view.
- **`/products` shows four per aisle** with "See all". Aisles, days and "Goes well with" wrap; nothing scrolls sideways.
- **Google map** (`ShopMap`) on the home and Visit pages, loaded only when near.
- Bakes are matched by product name in `lib/storefront/bakes.ts`. Fonts are kept in `app/fonts`, so a build never waits for Google.
- House rules: colour tokens only, one focus ring (`globals.css`), no text under 13px except the bag count, full screens in `svh`, buttons on one line, gradients eased, stock urgency always in words.
- Class names must live in `app/` or `components/`: Tailwind does not read `lib/`.

## The admin

Opens on **Today** (to confirm, payment to check, to pack, ready), one next
step per order. Buttons, boxes and fields come from `components/admin/ui.ts`. Also: **Expiry Dates** (take off the shelf, or put on an
offer that ends by itself), **Sale Events** and **Sales Report** (website
orders, by the day the payment was confirmed). Expiry only knows what is
entered with "Add stock with a date".

## Left before launch

- [ ] Sim checks the "Goes well with" lists
- [ ] Brighter photos for flour, colours and flavours (now dark grey)

- [ ] Top up the YCloud balance (USD 0.50 on 26 Dec 2026). Test mode is gone: messages are real
- [ ] **Blocks payment:** Store Settings in the live admin were never saved (checked 26 Dec 2026), so there is no DuitNow QR and customers can't pay. Add the QR, check hours and WhatsApp number, Save
- [ ] Sim turns on order alerts on each device (iPhone/iPad: Add to Home Screen first)
- [ ] One full test order on the live site with a real phone
- [ ] Google Search Console and Business Profile
- [ ] Photos for products without one; best sellers and chilled items marked
- [x] Firestore: rules tightened and deployed, stock history index, daily backups, delete protection (`SECURITY.md`)

## Later

- Meta Business Verification, then the WhatsApp code at checkout (`WHATSAPP_SETUP.md`)
- The DuitNow QR as a picture inside the WhatsApp message (needs a new template)
- Remember the customer's name and phone on their own phone
- Accept a PDF receipt
- The old stock counting behind `/api/admin/stock/*` and `/api/admin/sales*` has no screen any more; remove it once no live product uses it
