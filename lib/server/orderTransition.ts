import { after } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import type { AdminCaller } from '@/lib/server/adminAuth'
import { withContentionRetry } from '@/lib/server/contention'
import { writeAudit } from '@/lib/server/audit'
import { refreshShop } from '@/lib/server/refreshShop'
import { StockSession } from '@/lib/server/stock'
import { reserve, release, deduct } from '@/lib/inventory/engine'
import { MILLI, formatQty } from '@/lib/inventory/units'
import type { OrderStatus, OrderStock } from '@/types/order'
import { notifyOrder, type NotificationRecord } from '@/lib/server/orderNotifications'
import type { OrderMessage } from '@/lib/orderMessages'
import { pickupCodeMatches } from '@/lib/server/pickupCode'
import { collectOrderOp, confirmOrderOp, readBatch, readHold, releaseOrderOp, writeInvOp, type InvBatch, type InvHold } from '@/lib/server/invStock'

// new → confirmed is Sim's "Confirm order": it holds the stock, fixes the
// total and tells the customer to pay. new → paid stays for a customer who
// paid at the counter (and orders paid before Confirm existed).
const NEXT: Partial<Record<OrderStatus, OrderStatus[]>> = {
  new: ['confirmed', 'paid', 'cancelled'],
  confirmed: ['paid', 'cancelled'],
  awaiting_payment: ['paid', 'cancelled'],
  paid: ['ready', 'cancelled'],
  ready: ['collected', 'cancelled'],
}

/** The WhatsApp message each step sends the customer. Checking the payment
 *  sends none: the order page shows it, and "ready" follows soon after. */
const MESSAGE_FOR: Partial<Record<OrderStatus, OrderMessage>> = {
  confirmed: 'order_confirmed',
  ready: 'order_ready',
  cancelled: 'order_cancelled',
}

/** A step that can't be taken, with what to tell the person. */
export class Refused extends Error {
  status: number
  data: Record<string, unknown>
  constructor(message: string, status = 409, data: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.data = data
  }
}

interface Line {
  productId: string
  name: string
  qty: number
  baseQtyMilli: number
}

function linesOf(order: Record<string, unknown>): Line[] {
  if (!Array.isArray(order.items)) return []
  return order.items
    .filter((i): i is Record<string, unknown> => !!i && typeof i === 'object' && typeof (i as { productId?: unknown }).productId === 'string')
    .map((i) => {
      const qty = Math.max(0, Math.round(Number(i.qty) || 0))
      const base = typeof i.baseQtyMilli === 'number' && Number.isInteger(i.baseQtyMilli) ? i.baseQtyMilli : qty * MILLI
      return { productId: i.productId as string, name: typeof i.name === 'string' ? i.name : 'Item', qty, baseQtyMilli: base }
    })
    .filter((l) => l.baseQtyMilli > 0)
}

function sumByProduct(lines: { productId: string; baseQtyMilli: number }[]) {
  const m = new Map<string, number>()
  for (const l of lines) m.set(l.productId, (m.get(l.productId) ?? 0) + l.baseQtyMilli)
  return m
}

export interface Transition {
  orderId: string
  to: OrderStatus
  caller: AdminCaller
  baseUrl: string
  confirmedTotalSen?: number | null
  cancelReason?: string
  /** Cancelling: products of this order that ran out. */
  ranOut?: string[]
  /** From the scanner: the customer's pickup QR must be the real one. */
  pickupCode?: string | null
  /** Checked again inside the transaction, on the order as it is then. */
  only?: (order: Record<string, unknown>) => boolean
}

export interface TransitionResult {
  unchanged: boolean
  /** Ran out, but its stock count still says otherwise. */
  recount: string[]
  /** What became of the customer's message; null = none for this step, or still sending. */
  message: Pick<NotificationRecord, 'ok' | 'mode'> | null
}

/** How long the admin waits to hear whether WhatsApp took the message. */
const MESSAGE_WAIT_MS = 5000

/**
 * Moves an order to its next status — and, for products whose stock is
 * managed here, holds stock on confirm, deducts it on collect and releases
 * it on cancel, all in one transaction with the status change. Repeating a
 * step (double tap, two phones) is a no-op: the order's own status and
 * `stock.state` say what has already happened.
 */
export async function transitionOrder({ orderId, to, caller, baseUrl, confirmedTotalSen = null, cancelReason = '', ranOut = [], pickupCode = null, only }: Transition): Promise<TransitionResult> {
  const db = getAdminDb()
  const ref = db.collection('orders').doc(orderId)
  // Two taps (or two phones) at the same moment: the one that loses the
  // race runs again and finds the step already done.
  const result: { unchanged: boolean; recount: string[] } = await withContentionRetry(() => db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new Refused('Order not found.', 404)
    const order = snap.data() as Record<string, unknown>
    const current = (typeof order.status === 'string' ? order.status.toLowerCase() : '') as OrderStatus
    if (pickupCode !== null && !pickupCodeMatches(orderId, order.accessToken, pickupCode)) {
      throw new Refused("This QR code doesn't match the order. Check the customer's order page before handing anything over.", 403)
    }
    if (only && !only(order)) throw new Refused('This order has moved on.')
    if (current === to) return { unchanged: true, recount: [] }
    if (!NEXT[current]?.includes(to)) {
      throw new Refused(`This order is ${current || 'in an unknown state'}; it can't be marked ${to}.`)
    }

    // Verifying payment on a new order also does what Accept did: hold the
    // stock and fix the total (the order total the customer paid).
    const confirming = to === 'confirmed' || (to === 'paid' && current === 'new')
    let paidTotalSen: number | null = null
    let fixedTotalSen = confirmedTotalSen
    if (to === 'confirmed' && fixedTotalSen === null) {
      // Fully priced order: the total the customer already saw.
      const known = typeof order.estimatedTotalSen === 'number' ? order.estimatedTotalSen : Math.round(Number(order.estimatedTotal) * 100)
      if (order.priceToConfirm === true || !Number.isInteger(known) || known < 0) throw new Refused('Enter a valid total.', 400)
      fixedTotalSen = known
    }
    if (to === 'paid' && current === 'new') {
      if (order.priceToConfirm === true && order.confirmedTotal == null) {
        throw new Refused('This older order has items without a price. Set the final total with Accept first.')
      }
      if (order.confirmedTotal == null) {
        paidTotalSen = typeof order.estimatedTotalSen === 'number' ? order.estimatedTotalSen : Math.round(Number(order.estimatedTotal) * 100)
      }
    }

    const lines = linesOf(order)
    const stock = (order.stock ?? null) as OrderStock | null
    const session = new StockSession(tx, caller)
    await session.load([...new Set(lines.map((l) => l.productId))])

    // Everything not on the old (Phase 2) managed-stock path is kept in the
    // shared SBH Inventory system (same as the iPad): confirm holds it,
    // collect takes it off the soonest-expiring batches, cancel lets go.
    const hold = readHold(order.inv)
    const invLines = lines.filter((l) => !session.item(l.productId).config.managed).map((l) => ({ productId: l.productId, qtyMilli: l.baseQtyMilli }))
    const batchesByProduct = new Map<string, InvBatch[]>()
    if (to === 'collected' && hold?.state !== 'collected') {
      const ids = [...new Set((hold?.lines ?? invLines).map((l) => l.productId))]
      for (let i = 0; i < ids.length; i += 30) {
        const snap = await tx.get(db.collection('batches').where('productId', 'in', ids.slice(i, i + 30)))
        for (const d of snap.docs) {
          const b = readBatch(d.id, d.data())
          if (b.qtyMilli > 0) batchesByProduct.set(b.productId, [...(batchesByProduct.get(b.productId) ?? []), b])
        }
      }
    }
    let newHold: InvHold | null = null

    // "Ran out" ticked while cancelling: the shop stops selling it at once.
    // A counted product follows its count, so that count is what's wrong:
    // it comes back in `recount` for Sim to correct.
    const recount: string[] = []
    const switchOff: string[] = []
    const ranOutLines = to === 'cancelled' ? [...new Map(lines.filter((l) => ranOut.includes(l.productId)).map((l) => [l.productId, l])).values()] : []
    if (ranOutLines.length) {
      const catalog = await tx.getAll(...ranOutLines.map((l) => db.collection('publicCatalog').doc(l.productId)))
      ranOutLines.forEach((l, i) => {
        const availability = catalog[i].data()?.availability
        const item = session.item(l.productId)
        if (item.config.managed || availability === 'in_stock' || availability === 'low') recount.push(l.name)
        else if (item.product) switchOff.push(l.productId)
      })
    }

    let newStock: OrderStock | null = stock
    const legacyStockCounts: { ref: FirebaseFirestore.DocumentReference; value: number }[] = []

    if (confirming) {
      const need = sumByProduct(lines.filter((l) => session.item(l.productId).config.managed))
      const short = [...need.entries()]
        .filter(([id, n]) => n > session.available(id))
        .map(([id, n]) => {
          const it = session.item(id)
          return {
            productId: id,
            name: lines.find((l) => l.productId === id)!.name,
            needed: formatQty(n, it.config.baseUnit),
            available: formatQty(Math.max(0, session.available(id)), it.config.baseUnit),
          }
        })
      if (short.length) {
        throw new Refused(
          `Not enough stock to confirm: ${short.map((s) => `${s.name} (need ${s.needed}, only ${s.available} available)`).join('; ')}.`,
          409,
          { short }
        )
      }
      for (const [id, n] of need) session.apply(id, (s) => reserve(s, n), { orderId })
      newStock = need.size ? { state: 'reserved', lines: [...need].map(([productId, qtyMilli]) => ({ productId, qtyMilli })) } : null
      if (!hold && invLines.length) {
        const r = confirmOrderOp(invLines)
        writeInvOp(db, tx, r.op, caller)
        newHold = r.hold
      }
    }

    if (to === 'collected') {
      const held = new Map((stock?.state === 'reserved' ? stock.lines : []).map((l) => [l.productId, l.qtyMilli]))
      const deducted: OrderStock['lines'] = []
      for (const [id, n] of sumByProduct(lines)) {
        const it = session.item(id)
        const reservedQty = held.get(id) ?? 0
        if (it.config.managed) {
          session.apply(id, (s) => deduct(s, n, 'sale', reservedQty), { orderId })
          if (reservedQty > n) session.apply(id, (s) => release(s, reservedQty - n), { orderId })
          deducted.push({ productId: id, qtyMilli: n })
        } else if (reservedQty > 0 && it.invExists) {
          // Held while managed, product switched off since: just let go of the hold.
          session.apply(id, (s) => release(s, reservedQty), { orderId, note: 'product no longer managed' })
        } else if (typeof it.product?.stockCount === 'number') {
          // Unchanged legacy behaviour for unmanaged products.
          legacyStockCounts.push({ ref: it.productRef, value: Math.max(0, it.product.stockCount - Math.round(n / MILLI)) })
        }
      }
      newStock = deducted.length ? { state: 'deducted', lines: deducted } : stock ? { ...stock, state: 'released' } : null
      if (hold?.state !== 'collected' && (hold?.lines.length || invLines.length)) {
        const r = collectOrderOp(hold?.state === 'released' ? null : hold, invLines, batchesByProduct)
        writeInvOp(db, tx, r.op, caller)
        newHold = r.hold
      }
    }

    if (to === 'cancelled' && hold?.state === 'reserved') {
      const r = releaseOrderOp(hold)
      writeInvOp(db, tx, r.op, caller)
      newHold = r.hold
    }

    if (to === 'cancelled' && stock?.state === 'reserved') {
      for (const l of stock.lines) {
        if (session.item(l.productId).invExists) session.apply(l.productId, (s) => release(s, l.qtyMilli), { orderId })
      }
      newStock = { ...stock, state: 'released' }
    }

    const nowIso = new Date().toISOString()
    const history = Array.isArray(order.statusHistory) ? order.statusHistory : []
    tx.update(ref, {
      status: to,
      updatedAt: nowIso,
      statusHistory: [...history, { status: to, at: nowIso }],
      ...(to === 'confirmed' && { confirmedTotal: fixedTotalSen! / 100, confirmedTotalSen: fixedTotalSen }),
      ...(paidTotalSen !== null && { confirmedTotal: paidTotalSen / 100, confirmedTotalSen: paidTotalSen }),
      ...(to === 'paid' && { paymentStatus: 'verified', paymentVerifiedAt: nowIso }),
      ...(to === 'cancelled' && { cancelReason }),
      ...(newStock ? { stock: newStock } : {}),
      ...(newHold ? { inv: newHold } : {}),
    })
    session.commit()
    for (const id of switchOff) tx.update(db.collection('products').doc(id), { inStock: false })
    for (const s of legacyStockCounts) tx.update(s.ref, { stockCount: s.value })
    writeAudit(tx, caller, {
      action: 'order.status',
      entityType: 'order',
      entityId: orderId,
      before: { status: current },
      after: { status: to, ...(newStock && { stock: newStock.state }), ...(newHold && { inv: newHold.state }) },
    })
    return { unchanged: false, recount }
  }))
  if (!result.unchanged && to === 'cancelled' && ranOut.length) refreshShop()
  const message = MESSAGE_FOR[to]
  if (result.unchanged || !message) return { ...result, message: null }
  const sending = notifyOrder(orderId, message, baseUrl)
  after(() => sending) // finishes even if we stop waiting for it
  const record = await Promise.race([sending, new Promise<null>((done) => setTimeout(done, MESSAGE_WAIT_MS, null))])
  return { ...result, message: record && { ok: record.ok, mode: record.mode } }
}
