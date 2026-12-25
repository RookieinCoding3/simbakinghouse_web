# Progress

Updated 25 Dec 2026.

## The order flow (the rule everything else follows)

1. Customer browses, orders and checks out. Nothing to pay yet.
2. Sim gets an alert on her phone/iPad and taps **Confirm order** (this holds the stock).
3. Customer is asked to pay: DuitNow QR on the order page, then uploads the receipt.
4. Sim gets a receipt alert, checks it, taps **Verify payment**, and packs.
5. **Mark ready** puts the pickup QR on the customer's order page.
6. The shop scans that QR and the order is marked collected by itself.

Customer messages go by WhatsApp when automatic sending is on. Until then
the admin has a *Send … myself* button with the message typed.

A customer who leaves the order page gets back to it from the strip under
the header, or **Your orders** (footer, or the person icon). No account: the
links are kept in their own browser.

Courier collection is hidden for now: `COURIER_PICKUP_ON` in
`lib/server/orderTypes.ts` (put the Terms sentence back with it).

## The shop front

Home asks **What are you baking?** (search + `/bake/<slug>` pages), then
offers, ready-made sets and every aisle in turn. Bakes and sets are matched
by product name in `lib/storefront/bakes.ts`: renaming a product in the admin
can drop it from a set. The menu (phones, iPads) lists every page.

## Left before launch

- [ ] Sim checks the three ready-made sets and the "Goes well with" lists
- [ ] Brighter photos for flour, colours and flavours (now dark grey)

- [ ] Meta Business Verification for the portfolio that owns the WhatsApp account, then submit `otp_verification` (`WHATSAPP_SETUP.md`)
- [ ] YCloud settings in Vercel Production, balance topped up, then remove `ALLOW_PROD_MOCK`. **Test mode is still on, and since 25 Dec 2026 no banner says so:** no WhatsApp is really sent and the checkout code shows on the page
- [ ] Store Settings in the live admin: DuitNow QR, hours, WhatsApp number
- [ ] Sim turns on order alerts on each device (iPhone/iPad: Add to Home Screen first)
- [ ] One full test order on the live site with a real phone
- [ ] Google Search Console and Business Profile
- [ ] Photos for products without one; best sellers and chilled items marked
- [x] Firestore: rules tightened and deployed, stock history index, daily backups, delete protection (`SECURITY.md`)
