import { NextRequest, NextResponse, after } from 'next/server'
import { applyPromos } from '@/lib/promotions/engine'
import { parsePromotions } from '@/lib/promotions/validate'
import { getAdminDb } from '@/lib/firebase/admin'
import { resolveLines, neededPerProduct, LineError } from '@/lib/server/lines'
import { validateOrderInput } from '@/lib/orderValidation'
import { readShopSettingsAdmin } from '@/lib/server/shopSettings'
import { fetchOrderTypes } from '@/lib/server/orderTypes'
import { lastFourDigits } from '@/lib/phone'
import { verifyFirebaseIdToken } from '@/lib/firebase/verifyIdToken'
import { isHoneypotTripped, isSubmittedTooFast } from '@/lib/botDefense'
import { verifyCheckoutToken } from '@/lib/checkoutToken'
import { getClientIp, hashIp } from '@/lib/clientIp'
import { checkAndRecordOrderAttempt, refundOrderAttempt, RateLimitExceeded, formatRetryAfter, type AttemptReceipt } from '@/lib/orderRateLimit'
import { withContentionRetry, Busy } from '@/lib/server/contention'
import type { Order, OrderItem } from '@/types/order'
import { isPhoneVerified } from '@/lib/server/phoneVerification'
import { phoneVerificationRequired } from '@/lib/whatsapp'
import { newAccessToken } from '@/lib/server/orderAccess'
import { pushToOwners } from '@/lib/server/ownerPush'

// Orders are written here via the Admin SDK, not from the client through
// Firestore rules — same pattern as app/api/analytics/route.ts. That keeps
// Firestore's client-facing rules closed for /orders entirely: nothing
// needs opening there for checkout to work.
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>

    // Checked before anything else touches Firestore: cheapest possible
    // rejection for the most obvious bot traffic.
    if (isHoneypotTripped(b.company)) {
      return NextResponse.json({ error: 'Something went wrong, please try again' }, { status: 400 })
    }

    if (!verifyCheckoutToken(b.formToken, b.formIssuedAt)) {
      return NextResponse.json(
        { error: 'Your checkout session expired — please reload the page and try again' },
        { status: 400 }
      )
    }
    if (isSubmittedTooFast(b.formIssuedAt as number, Date.now())) {
      return NextResponse.json(
        { error: 'Please take a moment to review your order before sending' },
        { status: 400 }
      )
    }

    const [settings, orderTypes] = await Promise.all([readShopSettingsAdmin(), fetchOrderTypes()])
    const validated = validateOrderInput(body, settings.pickup, orderTypes)
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 })
    }
    const { data } = validated

    // The number must be one this device verified on WhatsApp (OTP, then a
    // 30-day signed cookie) — see app/api/verify.
    if (phoneVerificationRequired() && !(await isPhoneVerified(request, data.customerPhone))) {
      return NextResponse.json({ error: 'Verify your WhatsApp number to place the order.', needsVerification: true }, { status: 403 })
    }

    // Optional: stamp the order with the signed-in user's uid so it shows
    // up in their order history (app/api/orders/mine). Guest checkout
    // (no/invalid token) is untouched — this never blocks order creation.
    const authHeader = request.headers.get('Authorization')
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
    const userId = await verifyFirebaseIdToken(bearerToken)

    const ipHash = hashIp(getClientIp(request))
    let receipt: AttemptReceipt
    try {
      receipt = await checkAndRecordOrderAttempt({ phone: data.customerPhone, ipHash })
    } catch (error) {
      if (error instanceof RateLimitExceeded) {
        return NextResponse.json(
          { error: `Too many orders — please try again in ${formatRetryAfter(error.retryAfterMs)}` },
          { status: 429 }
        )
      }
      throw error
    }

    const db = getAdminDb()
    const counterRef = db.collection('counters').doc('orders')
    const nowIso = new Date().toISOString()
    const productIds = [...new Set(data.items.map((i) => i.productId))]

    // The order number counter is one shared doc: retried on a lost race
    // (nothing committed). If it still can't be written, give back the
    // rate-limit slot this attempt used, then answer Busy (503).
    const placeOrder = () => withContentionRetry(() => db.runTransaction(async (transaction) => {
      // Firestore transactions require all reads before any writes.
      const [counterSnap, ...productSnaps] = await transaction.getAll(
        counterRef,
        ...productIds.map((id) => db.collection('products').doc(id))
      )
      // The only prices an order is ever written with: read here from the
      // product docs, by sell unit — never from the client's request.
      const lines = resolveLines(data.items, new Map(productIds.map((id, i) => [id, productSnaps[i]])), null, 'online')

      // Refuse what the shop shows as out of stock (its page may be up to 5
      // minutes old, or the item was already in the bag). Same rule as
      // productAvailability: the SBH Inventory iPad's catalogue decides,
      // else Sim's own In stock / Out of stock switch. No numbers.
      const catalogSnaps = await transaction.getAll(...productIds.map((id) => db.collection('publicCatalog').doc(id)))
      for (const [i, id] of productIds.entries()) {
        const availability = catalogSnaps[i].data()?.availability
        const line = lines.find((l) => l.productId === id)
        const bySwitch = availability === 'ask_us' || (availability !== 'in_stock' && availability !== 'low' && !line?.managed)
        if (availability === 'out' || (bySwitch && productSnaps[i].data()?.inStock === false)) {
          const name = line?.name ?? 'This item'
          throw new LineError(`Sorry, ${name} is out of stock. Remove it from your bag to continue.`, 409, id)
        }
      }

      // Stock is checked only for products Sim has switched to managed; it is
      // not held until she confirms the order. Every other product is
      // ordered exactly as before.
      const need = neededPerProduct(lines.filter((l) => l.managed))
      if (need.size > 0) {
        const invSnaps = await transaction.getAll(...[...need.keys()].map((id) => db.collection('inventory').doc(id)))
        for (const [i, id] of [...need.keys()].entries()) {
          const inv = invSnaps[i].data() ?? {}
          const available = (Number(inv.onHandMilli) || 0) - (Number(inv.reservedMilli) || 0)
          const name = lines.find((l) => l.productId === id)!.name
          if (available <= 0) throw new LineError(`Sorry, ${name} is out of stock. Remove it from your bag to continue.`, 409, id)
          if (need.get(id)! > available) {
            throw new LineError(`We don't have enough ${name} for that quantity. Try fewer, or ask us on WhatsApp.`, 409, id)
          }
        }
      }

      const items: OrderItem[] = lines.map((l) => ({
        productId: l.productId,
        name: l.name,
        qty: l.qty,
        unitPriceSnapshot: l.unitPriceSen === null ? null : l.unitPriceSen / 100,
        sellUnitId: l.unit.id,
        sellUnitLabel: l.unit.label,
        factorMilli: l.unit.factorMilli,
        baseQtyMilli: l.baseQtyMilli,
        unitPriceSen: l.unitPriceSen,
      }))
      // Lines priced "on request" are kept in the order but left out of the total.
      const listTotalSen = lines.reduce((sum, l) => sum + (l.lineTotalSen ?? 0), 0)
      // Sale events, priced HERE (the cart only shows the same calculation).
      const promoSnap = await transaction.get(db.collection('settings').doc('promotions'))
      const klToday = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
      const promo = applyPromos(
        lines.map((l) => ({ key: `${l.productId}::${l.unit.id}`, productId: l.productId, qty: l.qty, unitPriceSen: l.unitPriceSen })),
        parsePromotions(promoSnap.exists ? promoSnap.data() : undefined).promos,
        klToday,
      )
      const totalSen = listTotalSen - promo.totalDiscountSen

      const next = (counterSnap.exists ? (counterSnap.data()?.seq ?? 0) : 0) + 1
      const id = `SBH-${String(next).padStart(4, '0')}`
      const accessToken = newAccessToken()
      const order: Order = {
        orderId: id,
        status: 'new',
        paymentStatus: 'unpaid',
        accessToken,
        userId,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        phoneLast4: lastFourDigits(data.customerPhone),
        fulfilment: data.fulfilment,
        ...(data.courierNote && { courierNote: data.courierNote }),
        collectDate: data.collectDate,
        collectTime: data.collectTime,
        pickupSlot: { date: data.pickupSlot.date, start: data.pickupSlot.start, end: data.pickupSlot.end, session: data.pickupSlot.session, label: data.pickupSlot.label },
        notes: data.notes,
        items,
        estimatedTotal: totalSen / 100,
        estimatedTotalSen: totalSen,
        ...(promo.totalDiscountSen > 0 && {
          promo: { subtotalSen: listTotalSen, totalDiscountSen: promo.totalDiscountSen, discounts: promo.discounts },
        }),
        priceToConfirm: false,
        confirmedTotal: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [{ status: 'new', at: nowIso }],
      }

      transaction.set(counterRef, { seq: next }, { merge: true })
      transaction.set(db.collection('orders').doc(id), order)
      return { orderId: id, total: totalSen / 100, accessToken }
    }))
    let placed: Awaited<ReturnType<typeof placeOrder>>
    try {
      placed = await placeOrder()
    } catch (error) {
      if (error instanceof Busy) {
        await refundOrderAttempt(receipt).catch((e) => console.error('[orders] could not refund rate-limit slot:', e))
      }
      throw error
    }
    const { orderId, total, accessToken } = placed

    // Tell Sim, after the response (never delays or fails the order). The
    // customer's "pay now" message goes out when she confirms.
    after(() => pushToOwners({ title: `New order ${orderId}`, body: `RM ${total.toFixed(2)} · ${data.pickupSlot.date}, ${data.pickupSlot.label}. Tap to confirm.`, path: `/admin/orders/${orderId}`, tag: `${orderId}:new` }))

    return NextResponse.json({ orderId, total, accessToken }, { status: 201 })
  } catch (error) {
    if (error instanceof Busy) {
      // A burst of orders at the same moment, not the customer's fault: the
      // same wording as the rate limit, never a generic error.
      return NextResponse.json(
        { error: `Too many orders — please try again in ${formatRetryAfter(60_000)}` },
        { status: 503, headers: { 'Retry-After': '60' } }
      )
    }
    if (error instanceof LineError) {
      return NextResponse.json({ error: error.message, productId: error.productId }, { status: error.status })
    }
    console.error('[orders] failed to create order:', error)
    return NextResponse.json({ error: 'Something went wrong, please try again' }, { status: 500 })
  }
}
