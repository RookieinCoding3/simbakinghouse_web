# WhatsApp setup (through YCloud)

The site sends five kinds of WhatsApp message **from the shop's number,
+60 12-866 4836**: the checkout verification code, and four order updates.
It sends them through **YCloud** (an official Meta Business Solution
Provider, API v2: `https://api.ycloud.com/v2`, key in the `X-API-Key`
header). Code: `lib/whatsapp.ts` (templates + sending),
`lib/server/orderNotifications.ts` (order messages), `app/api/verify/*`
(codes), `scripts/ycloud-templates.ts` (submits the templates).

- The checkout code goes through `POST /v2/whatsapp/messages/sendDirectly`
  (synchronous: a refusal shows at once and blocks the order).
- Order updates go through the queued `POST /v2/whatsapp/messages`:
  "sent" in the admin's message log means YCloud **accepted** it. A later
  delivery failure (customer not on WhatsApp, template paused…) shows in the
  YCloud console under *WhatsApp → Messages*, not in the admin.

Until `WHATSAPP_MODE=ycloud` is set the site runs in **mock mode**:
messages are only printed to the server log. That is fine on previews and
locally, but **on the live site (Vercel Production) checkout fails
closed**: a verification code is always required there, and mock mode
can't send one, so customers see "We can't send verification codes right
now" and no order is placed.

To test the whole flow on the live domain before WhatsApp works (no real
customers yet), set **`ALLOW_PROD_MOCK=true`** in Vercel Production and
redeploy: mock mode then works there (messages only logged, the checkout
code shown on the page — add `PHONE_VERIFICATION=required` to click
through the code step, otherwise it is skipped) and a yellow **"TEST MODE
— WhatsApp notifications disabled"** banner shows on the shop and the
admin. **Delete `ALLOW_PROD_MOCK` and redeploy as soon as YCloud sending
works.**

---

## 1. Account (done)

- YCloud account with an API key (*YCloud console → Developers → API
  Keys*). The key is a secret: only in `.env.local` and Vercel, never in
  the code or a commit.
- WhatsApp Business Account **2506893919750922**, sender number
  **+60128664836**, connected in YCloud.
- **Billing**: YCloud charges each message (Meta's fee for Malaysia —
  utility and authentication about RM 0.056 each on Meta's rate card in
  Dec 2026 — plus YCloud's own pricing) from the **prepaid YCloud
  balance**. Keep it topped up: with no balance, sends fail with
  `BALANCE_INSUFFICIENT`. Check *YCloud console → Billing* and YCloud's
  pricing page for current rates; turn on the low-balance alert.

## 2. Meta Business Verification (pending)

Meta only allows **Authentication** templates (the checkout code) after the
business is verified (*business.facebook.com → Business settings →
Security Center*, with the SSM registration documents). Until then
creating `otp_verification` fails with Meta error **10**: *"This WhatsApp
business account does not have permission to create message template"*.
Verification also lifts sending limits and shows **Sim Baking House** as
the verified display name.

**Once verified**, submit the templates again (step 3): the script creates
`otp_verification` and leaves the others as they are.

## 3. The five message templates

Submitted from this repo, word for word from `lib/whatsapp.ts`:

```
npx tsx scripts/ycloud-templates.ts submit   # create missing ones; resubmit rejected ones
npx tsx scripts/ycloud-templates.ts status   # review status of all five
```

It reads `YCLOUD_API_KEY` and `YCLOUD_WABA_ID` from the environment or
`.env.local` and never prints the key. All five are language **English
(`en`)**. Review usually takes minutes to a day; the YCloud console
(*WhatsApp → Templates*) shows the same status.

### `otp_verification` — category **Authentication**
- Copy code button (*Copy code*), the security recommendation, and a
  **5-minute** expiry (the site's codes expire after 5 — `OTP_TTL_MINUTES`
  in `lib/whatsapp.ts`); message lifetime 300 seconds.
- Body (fixed by Meta): `{{1}} is your verification code. For your security, do not share this code.` Footer: `This code expires in 5 minutes.`
- Sample: `{{1}}` = `123456`

### `order_confirmed` — category **Utility**
Sent when Sim taps **Confirm order** (not when the order is placed): it is
the "please pay now" message.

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

Pickup time: {{3}}

Show the pickup QR code on your order page at the counter: {{4}}

Sim Baking House
```
Samples: `Mei Ling` · `SBH-0042` · `Wed, 23 Dec 2026 · 7:00 – 7:30 AM` · `https://www.simbakinghouse.com.my/order/SBH-0042?t=abc#pickup-qr`

(An earlier version with a Google Maps "Shop location" link was rejected by
Meta as `INCORRECT_CATEGORY`; the order page shows the map instead.)

### `order_cancelled` — category **Utility**
```
Hi {{1}}, your order {{2}} has been cancelled.
Reason: {{3}}

Tap the button below to order the same items again.

Sim Baking House
```
Samples: `Mei Ling` · `SBH-0042` · `Butter is out of stock today`

**Button**: dynamic URL, text `Reorder these items`, URL `https://www.simbakinghouse.com.my/reorder?orderId={{1}}` (Meta allows
the one variable only at the end of the URL). Sample: `SBH-0042.abcDEF123`.
The site sends `<order code>.<order link token>`; `/reorder` opens that
order with "Reorder these items" ready (the token is what lets the customer
see their order; a bare code shows nothing).

Keep the wording as is: Meta rejects templates that start or end with a
variable, and re-categorises anything that sounds promotional as
*Marketing* (about 6× the price) or rejects it as `INCORRECT_CATEGORY`.
If you change wording, change `TEMPLATES` in `lib/whatsapp.ts` (`npm run
test:unit` checks the shape) and run the submit script: a rejected template
is resubmitted with the new text. An approved template keeps its approved
text until edited in the YCloud console.

## 4. Test on a Vercel Preview

Vercel → Project → Settings → Environment Variables → **Preview**:

```
WHATSAPP_MODE=ycloud
YCLOUD_API_KEY=<the key>
YCLOUD_FROM_NUMBER=+60128664836
WHATSAPP_TEMPLATE_LANG=en
PHONE_VERIFICATION=off      # until otp_verification is approved
```

Redeploy the preview. Place an order with **your own WhatsApp number**:
nothing is sent yet. In the admin: Confirm order (you get the "pay now"
message) → Verify payment → Mark ready → scan the customer's QR (the order
completes by itself) → cancel another order, and check each message. While
automatic sending is off or a send fails, the order page in the admin has a
*Send … myself* button that opens WhatsApp with the message typed. The admin order page lists every send (✓ / ✕ with the
error) and has *Resend*. When `otp_verification` is approved, remove
`PHONE_VERIFICATION` (unset = code required with `ycloud`) and check the
code step too.

## 5. Go live (Vercel Production)

Only when Business Verification is done and **all five** templates are
`APPROVED`:

```
WHATSAPP_MODE=ycloud
YCLOUD_API_KEY=<the key>
YCLOUD_FROM_NUMBER=+60128664836
WHATSAPP_TEMPLATE_LANG=en
```

Delete `ALLOW_PROD_MOCK` (and `PHONE_VERIFICATION` / `WHATSAPP_MOCK_SHOW_CODE`
if set — Production ignores them anyway). Redeploy, check the TEST MODE
banner is gone, and place one real order through every step.

## 6. Settings reference (Vercel → Environment Variables)

| Name | Value |
|---|---|
| `WHATSAPP_MODE` | `ycloud` (send) or `mock` (log only; default). Anything else = mock, which fails closed on Production |
| `YCLOUD_API_KEY` | YCloud API key (secret) |
| `YCLOUD_FROM_NUMBER` | `+60128664836` — the connected sender number, E.164 |
| `WHATSAPP_TEMPLATE_LANG` | `en` (the templates' language) |
| `YCLOUD_WABA_ID` | `2506893919750922` — only for `scripts/ycloud-templates.ts`; not needed in Vercel |
| `PHONE_VERIFICATION` | Previews / local only. Unset = ask for a code exactly when `ycloud` is on; `required` / `off` to force. **Ignored on Production, where a code is always required.** |
| `PUBLIC_SITE_URL` | Optional; links in messages. Production uses the real domain automatically. |
| `ALLOW_PROD_MOCK` | **Temporary.** `true` = test mode on Production (mock WhatsApp + banner). Delete once YCloud sending works. |

## 7. When a message fails

The admin order page shows the error next to the message: YCloud's code,
or Meta's when Meta refused it. Common ones:

| Code | Meaning | Fix |
|---|---|---|
| `UNAUTHORIZED` | Wrong or revoked API key | Check `YCLOUD_API_KEY` |
| `BALANCE_INSUFFICIENT` | YCloud balance empty | Top up in YCloud → Billing |
| `132001` | Template not found in `en` or not approved yet | `npx tsx scripts/ycloud-templates.ts status` |
| `132000` | Wrong number of variables | Template wording differs from `lib/whatsapp.ts` |
| `131026` | Undeliverable (number not on WhatsApp, or the customer blocked the shop) | Call or message the customer another way |
| `131056` / `130429` | Sending too fast / rate limit | Wait; resend from the order page |
| `131048` | Restricted for spam / quality | Check the number's quality rating in YCloud |

Queued order updates that fail later appear in the YCloud console
(*WhatsApp → Messages*). A failed WhatsApp send never blocks an order or
a status change; the customer's order page always shows the current
status, QR and receipt.
