# WhatsApp setup (Meta WhatsApp Cloud API, direct)

The site sends five kinds of WhatsApp message **from the shop's number**:
the checkout verification code, and four order updates. It talks to Meta's
WhatsApp Cloud API directly — no reseller, no extra monthly platform fee.
Code: `lib/whatsapp.ts` (templates + sending), `lib/server/orderNotifications.ts`
(order messages), `app/api/verify/*` (codes).

Until this is set up the site runs in **mock mode**: messages are only
printed to the server log. That is fine on previews and locally, but **on
the live site (Vercel Production) checkout fails closed**: a verification
code is always required there, and mock mode can't send one, so customers
see "We can't send verification codes right now" and no order is placed.
**Finish steps 1–5 before taking real orders.**

To test the whole flow on the live domain before then (no real customers
yet), set **`ALLOW_PROD_MOCK=true`** in Vercel Production and redeploy:
mock mode then works there (messages only logged, the checkout code shown
on the page — add `PHONE_VERIFICATION=required` to click through the code
step, otherwise it is skipped) and a yellow **"TEST MODE — WhatsApp
notifications disabled"** banner shows on the shop and the admin.
**Delete `ALLOW_PROD_MOCK` and redeploy as soon as the Cloud API works.**

---

## 1. Business account, Malaysia, MYR billing

1. Go to **business.facebook.com** and create (or open) the business
   **Sim Baking House**. Business info → address in **Malaysia**.
2. Go to **developers.facebook.com** → *My Apps* → **Create app** →
   use case *Other* → type **Business** → link it to the business above.
   On the app, **Add product → WhatsApp → Set up**. Meta creates a
   *WhatsApp Business Account* (WABA) and a free **test phone number**.
3. **Billing in ringgit.** The currency is fixed when the WhatsApp
   Business Account is created and **cannot be changed later**. If Meta
   asks for a currency while creating it, choose **MYR**. Then in
   *Business settings → Billing & payments* (Billing Hub) → *WhatsApp
   Business Account* → **Add payment method** (card), currency **MYR**.
   If your account was created in USD, create a new WhatsApp Business
   Account, pick MYR, and use that one.
4. **Business verification** (*Business settings → Security Center*):
   needs SSM registration documents. Not required for the test number, but
   required to lift sending limits and to show **Sim Baking House** as the
   verified display name.

Costs (Malaysia, Meta's MYR rate card when written, Dec 2026): utility and
authentication messages about **RM 0.056 each**; marketing far more (none
of ours are marketing). Check *developers.facebook.com/docs/whatsapp/pricing*
for current rates.

## 2. Create the five message templates

*WhatsApp Manager* (business.facebook.com/wa/manage) → **Message templates**
→ **Create template**. Language **English** (`en`) for all five. Names and
wording must match exactly (the code sends them by name). Each `{{n}}` is a
variable; Meta asks for a sample value for each.

### `otp_verification` — category **Authentication**
- Code delivery: **Copy code**. Button text: *Copy code*.
- Tick **Add security recommendation**.
- Tick **Add expiry time for the code**: **5 minutes** (the site's codes expire after 5 — `OTP_TTL_MINUTES` in `lib/whatsapp.ts`).
- Body (fixed by Meta): `{{1}} is your verification code. For your security, do not share this code.` Footer: `This code expires in 5 minutes.`
- Sample: `{{1}}` = `123456`

### `order_confirmed` — category **Utility**
```
Hi {{1}}, we have received your order {{2}}.

Items: {{3}}
Total: RM {{4}}
Pickup: {{5}}

Pay with the DuitNow QR and upload your receipt on your order page: {{6}}

Sim Baking House
```
Samples: `Mei Ling` · `SBH-0042` · `2 x Bread flour (1 kg), 1 x Butter` · `25.90` · `Wed, 23 Dec 2026 · 7:00 – 7:30 AM` · `https://www.simbakinghouse.com.my/order/SBH-0042?t=abc`

### `payment_verified` — category **Utility**
```
Hi {{1}}, your payment for order {{2}} is verified. We are preparing your order for pickup on {{3}}.

Order status: {{4}}

Sim Baking House
```
Samples: `Mei Ling` · `SBH-0042` · `Wed, 23 Dec 2026 · 7:00 – 7:30 AM` · `https://www.simbakinghouse.com.my/order/SBH-0042?t=abc`

### `order_ready` — category **Utility**
```
Hi {{1}}, your order {{2}} is ready for pickup.

Pickup: {{3}}
Shop location: {{4}}

Show your pickup QR code at the counter: {{5}}

Sim Baking House
```
Samples: `Mei Ling` · `SBH-0042` · `Wed, 23 Dec 2026 · 7:00 – 7:30 AM` · `https://www.google.com/maps/place/SIM+BAKING+HOUSE` · `https://www.simbakinghouse.com.my/order/SBH-0042?t=abc#pickup-qr`

### `order_cancelled` — category **Utility**
```
Hi {{1}}, your order {{2}} has been cancelled.
Reason: {{3}}

Tap the button below to order the same items again.

Sim Baking House
```
Samples: `Mei Ling` · `SBH-0042` · `Butter is out of stock today`

**Button** → *Visit website* → **Dynamic** URL. Text: `Reorder these items`.
URL: `https://www.simbakinghouse.com.my/reorder?orderId={{1}}` (Meta allows
the one variable only at the end of the URL). Sample: `SBH-0042.abcDEF123`.
The site sends `<order code>.<order link token>`; `/reorder` opens that
order with "Reorder these items" ready (the token is what lets the customer
see their order; a bare code shows nothing).

Keep the wording as is: Meta rejects templates that start or end with a
variable, and re-categorises anything that sounds promotional as
*Marketing* (about 6× the price). Approval usually takes minutes to a day.
If you change wording here, change `TEMPLATES` in `lib/whatsapp.ts` to match
(`npm run test:unit` checks the shape).

## 3. Test with Meta's free test number first

1. App dashboard → **WhatsApp → API Setup**.
2. Under *To*, **add your own phone** as a recipient and confirm the code
   Meta sends (the test number can only message up to 5 listed numbers).
3. Copy the **Phone number ID** of the *test* number and the **temporary
   access token** (valid 24 hours).
4. In `.env.local` (or a Vercel **Preview** environment):
   ```
   WHATSAPP_MODE=cloud_api
   WHATSAPP_PHONE_NUMBER_ID=<test number's Phone number ID>
   WHATSAPP_ACCESS_TOKEN=<temporary token>
   WHATSAPP_API_VERSION=v23.0      # or the latest version Meta lists
   ```
5. Place a test order with **your listed phone number**: you should get
   the code, then "order received". In the admin, Verify payment → Mark
   ready → Cancel another order, and check each message arrives. The admin
   order page lists every send (✓ / ✕ with Meta's error) and has *Resend*.

## 4. Permanent token

The 24-hour token stops working the next day. For real use:
*Business settings → Users → **System users** → Add* (role **Admin**) →
*Assign assets*: the app and the WhatsApp Business Account (full control)
→ **Generate new token** for the app, expiry **Never**, permissions
`whatsapp_business_messaging` and `whatsapp_business_management`.
Store it only in Vercel (`WHATSAPP_ACCESS_TOKEN`), never in the code.

## 5. Switch to the shop's own Malaysian SIM

1. Use a **dedicated SIM** that is **not** registered on the WhatsApp or
   WhatsApp Business phone app (if it is, delete that WhatsApp account on
   the phone first — the number can be on the app *or* the API, not both).
2. *WhatsApp Manager → Phone numbers → **Add phone number*** → display
   name **Sim Baking House** → category *Shopping and retail* → verify by
   SMS or voice call to the SIM.
3. Copy the new number's **Phone number ID**, set it as
   `WHATSAPP_PHONE_NUMBER_ID` in Vercel **Production**, with
   `WHATSAPP_MODE=cloud_api` and the permanent token. Redeploy.
4. Place one real order yourself and check every message.

## 6. Settings reference (Vercel → Environment Variables)

| Name | Value |
|---|---|
| `WHATSAPP_MODE` | `cloud_api` (live) or `mock` (log only; default) |
| `WHATSAPP_PHONE_NUMBER_ID` | From API Setup / Phone numbers |
| `WHATSAPP_ACCESS_TOKEN` | System user token (secret) |
| `WHATSAPP_API_VERSION` | e.g. `v23.0` |
| `WHATSAPP_TEMPLATE_LANG` | `en` (the templates' language) |
| `PHONE_VERIFICATION` | Previews / local only. Unset = ask for a code exactly when `cloud_api` is on; `required` / `off` to force. **Ignored on Production, where a code is always required.** |
| `PUBLIC_SITE_URL` | Optional; links in messages. Production uses the real domain automatically. |
| `ALLOW_PROD_MOCK` | **Temporary.** `true` = test mode on Production (mock WhatsApp + banner). Delete once the Cloud API is live. |

## 7. When a message fails

The admin order page shows Meta's error next to the message. Common ones:

| Code | Meaning | Fix |
|---|---|---|
| `131030` | Recipient not in the test number's allowed list | Add the number in API Setup, or switch to the real number |
| `132001` | Template name/language not found or not approved | Check the name and that it is *Active* in English |
| `132000` | Wrong number of variables | Template wording differs from `lib/whatsapp.ts` |
| `190` | Access token expired | Use the permanent system-user token |
| `131026` | Message undeliverable (number not on WhatsApp, or the customer blocked the shop) | Call or message the customer another way |
| `131056` / `130429` | Sending too fast / rate limit | Wait; resend from the order page |

A failed WhatsApp send never blocks an order or a status change; the
customer's order page always shows the current status, QR and receipt.
