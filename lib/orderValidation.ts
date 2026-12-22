import { normalizeMyPhone } from '@/lib/phone'
import { checkSlot, type PickupSettings, type PickupSlot } from '@/lib/pickup'
import type { Fulfilment } from '@/types/order'

export const MAX_ITEMS = 50
export const MAX_NAME_LENGTH = 100
export const MAX_ITEM_NAME_LENGTH = 200
export const MAX_NOTES_LENGTH = 500
export const MAX_COURIER_NOTE_LENGTH = 300
export const MAX_QTY = 99

export interface ValidatedOrderItem {
  productId: string
  /** Absent in carts saved before sell units existed = the product's first unit. */
  sellUnitId: string | null
  name: string
  qty: number
}

export interface ValidatedOrderInput {
  customerName: string
  customerPhone: string
  fulfilment: Fulfilment
  /** Grab / Lalamove booking details, for 'courier_pickup' ('' otherwise). */
  courierNote: string
  collectDate: string
  collectTime: string
  pickupSlot: PickupSlot
  notes: string
  items: ValidatedOrderItem[]
}

/** Which ways of collecting are on (set on the SBH Inventory iPad,
 *  invSettings/app.orderTypes). Customers book their own courier. */
export interface OrderTypes {
  pickup: boolean
  courierPickup: boolean
}
export const DEFAULT_ORDER_TYPES: OrderTypes = { pickup: true, courierPickup: true }

/**
 * Validates and normalises a raw checkout submission. Returns either
 * `{ ok: true, data }` or `{ ok: false, error }` with a message safe to
 * show the customer. The pickup slot is checked against the live slot
 * settings (lib/pickup.ts, the same rules the checkout page offers from):
 * a closed date, a switched-off or out-of-hours slot, or one already past
 * the same-day buffer is refused even if the page was bypassed.
 */
export function validateOrderInput(
  body: unknown,
  pickup: PickupSettings,
  orderTypes: OrderTypes = DEFAULT_ORDER_TYPES,
  now: number = Date.now()
): { ok: true; data: ValidatedOrderInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid request' }
  const b = body as Record<string, unknown>

  const nameRaw = typeof b.customerName === 'string' ? b.customerName.trim() : ''
  if (!nameRaw || nameRaw.length > MAX_NAME_LENGTH) {
    return { ok: false, error: 'Enter your name' }
  }

  const phone = typeof b.customerPhone === 'string' ? normalizeMyPhone(b.customerPhone) : null
  if (!phone) {
    return { ok: false, error: 'Enter a valid Malaysian phone number' }
  }

  // New orders: self pickup, or the customer's own Grab/Lalamove courier
  // collecting from the shop — whichever the shop has switched on.
  const fulfilment: Fulfilment | null =
    b.fulfilment === 'pickup' && orderTypes.pickup
      ? 'pickup'
      : b.fulfilment === 'courier_pickup' && orderTypes.courierPickup
        ? 'courier_pickup'
        : null
  if (!fulfilment) {
    return { ok: false, error: 'Choose how you will collect your order' }
  }
  const courierNote =
    fulfilment === 'courier_pickup' && typeof b.courierNote === 'string' ? b.courierNote.trim().slice(0, MAX_COURIER_NOTE_LENGTH) : ''

  const slotCheck = checkSlot(pickup, b.collectDate, b.collectTime, now)
  if (!slotCheck.ok) return { ok: false, error: slotCheck.error }
  const pickupSlot = slotCheck.slot

  const notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, MAX_NOTES_LENGTH) : ''

  if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > MAX_ITEMS) {
    return { ok: false, error: 'Your cart is empty' }
  }

  // Note: no price is read or validated here. unitPriceSnapshot, if the
  // client sends one, is simply ignored — app/api/orders re-prices every
  // item from Firestore after this returns (see resolveOrderItemPrices),
  // so there is nothing for a spoofed client-side price to affect.
  const items: ValidatedOrderItem[] = []
  for (const raw of b.items) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid item in cart' }
    const item = raw as Record<string, unknown>
    const productId = typeof item.productId === 'string' ? item.productId : null
    const name = typeof item.name === 'string' ? item.name.slice(0, MAX_ITEM_NAME_LENGTH) : null
    const qty = typeof item.qty === 'number' && Number.isInteger(item.qty) ? item.qty : null
    const sellUnitId = typeof item.sellUnitId === 'string' && item.sellUnitId.length <= 60 ? item.sellUnitId : null

    if (!productId || !name || !qty || qty < 1 || qty > MAX_QTY) {
      return { ok: false, error: 'Invalid item in cart' }
    }
    items.push({ productId, sellUnitId, name, qty })
  }

  return {
    ok: true,
    data: {
      customerName: nameRaw,
      customerPhone: phone,
      fulfilment,
      courierNote,
      collectDate: pickupSlot.date,
      collectTime: pickupSlot.start,
      pickupSlot,
      notes,
      items,
    },
  }
}
