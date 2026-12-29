# Progress

Updated 29 Dec 2026.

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

## Speed (29 Dec 2026, after the owner's first days of use)

- The server runs in Singapore (`regions` in `vercel.json`), beside the
  database. It was in the USA, so every tap crossed the world several times.
- Saving in the admin refreshes the shop at once (`lib/server/refreshShop.ts`);
  before, a change could take 5 minutes to show. New save routes must call it.
- The product list is kept on the device and uses small photos (`lib/admin/thumb.ts`).
- Order buttons say what they are doing, several orders can be handled at the
  same time, and each moves on as soon as it is saved.

- A sleeping phone or iPad loses its live connection without noticing. The
  admin now makes a new one when it is shown again, when someone pulls down
  (Home Screen app only; not on pages with a form), and when a saved step
  doesn't come back by itself (`lib/admin/live.ts`). New live screens must use
  `liveQuery` / `liveDoc` from there, not `onSnapshot`.
- iPad: an order stays open after its step instead of jumping to the next one.

## Twice, or all at once (29 Dec 2026)

Checked by `npm run test:busy` and the last check in `scripts/rate-limit.test.mts`.

- **Same order sent twice** (double tap, lost answer, reload): one order. The
  checkout page sends a code with each attempt (`lib/cart/orderRequest.ts`);
  the server keeps it in `orderRequests` and answers with the order it already
  made (`lib/server/orderRequest.ts`).
- **A crowd:** 60 new orders a minute for the whole shop (`GLOBAL_MAX`). The
  rest are told at once to try again in a minute; their bag stays. Order
  numbers are given out in groups (`lib/server/orderNumber.ts`): don't put a
  shared document back into each order's own transaction.
- **An order that fails** (sold out, too busy) doesn't use up the customer's
  3 tries an hour.
- **Last piece, two customers:** both may order; only one can be confirmed,
  for products with a counted stock. For the others Sim's shelf check decides.
- **Receipt while Sim verifies or cancels:** her step stays.
- **Paid twice:** money goes straight to the shop's bank, so the website can't
  see it. The QR hides after a receipt; the order page in the admin says when
  a customer sent more than one receipt. Refund by hand.
- **Bag:** the same in every tab. Signed in, the newer bag is used; only a
  guest's bag is joined on sign-in.

## Finding an order again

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
step per order. Buttons, boxes and fields come from `components/admin/ui.ts`. Also: **Sale Events** and **Sales Report** (website
orders, by the day the payment was confirmed).

- **Expiry dates are hidden** (`EXPIRY_ON` in `lib/admin/expiry.ts`) until packs of the same product packed on different days can be told apart. Saved dates are kept.
- **Goes well with**: Products → a product → "Goes well with". Up to 4; empty means the shop chooses (`lib/storefront/goesWith.ts`, `suggest.ts`).
- **Scanner**: `components/admin/QrCamera.tsx` reads the whole square, not only the middle.

## Left before launch

- [ ] Sim chooses "Goes well with" for the main products
- [ ] About page is live with stock photos: swap in 4 real ones (shop front, shelves, Sim, hands baking) and check the story is true
- [ ] Brighter photos for flour, colours and flavours (now dark grey)

- [ ] Top up the YCloud balance (USD 0.416 on 26 Dec 2026, about 14 orders). Messages are real
- [x] Store Settings saved in the live admin (26 Dec 2026)
- [ ] Sim turns on order alerts on each device (iPhone/iPad: Add to Home Screen first)
- [x] Full test orders on the live site with a real phone (SBH-0009, SBH-0010)
- [ ] Google Search Console and Business Profile
- [ ] Photos for products without one; best sellers and chilled items marked
- [x] Firestore: rules tightened and deployed, stock history index, daily backups, delete protection (`SECURITY.md`)

## Later

- Expiry dates again, with a sticker per packing day ("Packed 26 Dec") so batches can be told apart
- See if a WhatsApp message was delivered and try again by itself; a warning when the balance is low
- Meta Business Verification, then the WhatsApp code at checkout (`WHATSAPP_SETUP.md`)
- The DuitNow QR as a picture inside the WhatsApp message (needs a new template)
- Remember the customer's name and phone on their own phone
- Accept a PDF receipt
- The old stock counting behind `/api/admin/stock/*` and `/api/admin/sales*` has no screen any more; remove it once no live product uses it
