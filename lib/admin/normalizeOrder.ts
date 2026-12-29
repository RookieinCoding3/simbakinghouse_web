import type { OrderStatus, PaymentStatus } from '@/types/order'
import { pickupText } from '@/lib/pickup'

// Firestore data is untyped at runtime. Orders written by earlier versions
// of this app, the iOS admin, or by hand in the Console don't all have the
// shape types/order.ts describes — a missing `items`, a string total, a
// Timestamp instead of an ISO date. The admin used to cast raw docs `as
// Order` and call e.g. order.items.reduce(...) directly, so one such doc
// crashed the whole app. Everything the admin renders goes through here.

export const KNOWN_STATUSES: OrderStatus[] = ['new', 'confirmed', 'awaiting_payment', 'paid', 'ready', 'collected', 'cancelled']

export interface AdminOrderItem {
  productId: string
  name: string
  qty: number
  unitPrice: number | null
  /** Size the customer picked ("1 kg", "Bag of 25 kg"); '' on old orders. */
  sizeLabel: string
}

export interface AdminOrder {
  docId: string
  orderId: string
  /** A known status, or null when the stored value isn't one of them. */
  status: OrderStatus | null
  /** Exactly what's stored, for display when status is null. */
  rawStatus: string
  customerName: string
  customerPhone: string
  fulfilment: 'pickup' | 'courier_pickup' | 'delivery' | null
  courierNote: string
  /** Held by the iPad app: change status there, not here. */
  heldOnIpad: boolean
  /** Shared stock system (iPad + web): reserved | collected | released. */
  invState: 'reserved' | 'collected' | 'released' | null
  /** Sale-event discounts the server applied (estimatedTotal is after them). */
  promo: { subtotalSen: number; totalDiscountSen: number; discounts: { name: string; discountSen: number }[] } | null
  collectDate: string | null
  collectTime: string | null
  /** "Wed, 23 Dec 2026 · 6:30 – 7:00 AM" (slot), or the older date/time. */
  pickupLabel: string
  notes: string
  /** Missing on orders from before in-site payment: read from status. */
  paymentStatus: PaymentStatus
  receiptPath: string | null
  receiptUploadedAt: Date | null
  /** How many times the customer sent a receipt (only the last is kept). */
  receiptUploads: number
  /** For the customer's order link (null on older orders). */
  accessToken: string | null
  notifications: { key: string; at: string; ok: boolean; mode: string; error?: string }[]
  items: AdminOrderItem[]
  itemCount: number
  estimatedTotal: number | null
  /** Some lines are "Ask for price": estimatedTotal leaves them out. */
  priceToConfirm: boolean
  confirmedTotal: number | null
  cancelReason: string
  /** What happened to stock for this order (managed products only). */
  stockState: 'reserved' | 'deducted' | 'released' | null
  createdAt: Date | null
  statusHistory: { status: string; at: string }[]
  /** Human-readable list of anything that had to be patched — shown as a "legacy data" hint. */
  problems: string[]
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  // Firestore Timestamp (client or admin SDK) — duck-typed so this file
  // doesn't need to import either SDK.
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: unknown }).toDate === 'function') {
    try {
      return toDate((value as { toDate: () => Date }).toDate())
    } catch {
      return null
    }
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const s = toNumber((value as { seconds: unknown }).seconds)
    return s === null ? null : new Date(s * 1000)
  }
  return null
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function stockStateOf(value: unknown): AdminOrder['stockState'] {
  const state = value && typeof value === 'object' ? (value as { state?: unknown }).state : null
  return state === 'reserved' || state === 'deducted' || state === 'released' ? state : null
}

export function normalizeOrder(docId: string, raw: unknown): AdminOrder {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const problems: string[] = []

  const rawStatus = typeof d.status === 'string' ? d.status : ''
  const lowered = rawStatus.toLowerCase() as OrderStatus
  const status = KNOWN_STATUSES.includes(lowered) ? lowered : null
  if (!status) problems.push(rawStatus ? `unknown status "${rawStatus}"` : 'no status')
  else if (rawStatus !== lowered) problems.push(`status stored as "${rawStatus}"`)

  let items: AdminOrderItem[] = []
  if (Array.isArray(d.items)) {
    items = d.items
      .filter((it): it is Record<string, unknown> => !!it && typeof it === 'object')
      .map((it) => ({
        productId: str(it.productId),
        name: str(it.name) || 'Unnamed item',
        qty: Math.max(0, Math.round(toNumber(it.qty) ?? 0)),
        unitPrice: toNumber(it.unitPriceSnapshot),
        // The built-in size of an old product ("1 pc") says nothing: hide it.
        sizeLabel: it.sellUnitId === 'default' ? '' : str(it.sellUnitLabel),
      }))
  } else {
    problems.push('no items list')
  }

  const estimatedTotal = toNumber(d.estimatedTotal)
  if (d.estimatedTotal !== undefined && d.estimatedTotal !== null && typeof d.estimatedTotal !== 'number') {
    problems.push('total stored as text')
  }

  const createdAt = toDate(d.createdAt)
  if (d.createdAt && typeof d.createdAt !== 'string') problems.push('date stored in an old format')

  const fulfilment = d.fulfilment === 'pickup' || d.fulfilment === 'courier_pickup' || d.fulfilment === 'delivery' ? d.fulfilment : null

  return {
    docId,
    orderId: str(d.orderId) || docId,
    status,
    rawStatus,
    customerName: str(d.customerName) || '(no name)',
    customerPhone: str(d.customerPhone),
    fulfilment,
    courierNote: str(d.courierNote),
    heldOnIpad: !!d.inv && typeof d.inv === 'object',
    invState: d.inv && typeof d.inv === 'object' && ['reserved', 'collected', 'released'].includes((d.inv as { state?: string }).state ?? '') ? ((d.inv as { state: 'reserved' | 'collected' | 'released' }).state) : null,
    promo:
      d.promo && typeof d.promo === 'object' && Array.isArray((d.promo as { discounts?: unknown }).discounts)
        ? {
            subtotalSen: Number((d.promo as { subtotalSen?: unknown }).subtotalSen) || 0,
            totalDiscountSen: Number((d.promo as { totalDiscountSen?: unknown }).totalDiscountSen) || 0,
            discounts: ((d.promo as { discounts: unknown[] }).discounts as { name?: unknown; discountSen?: unknown }[]).map((x) => ({ name: String(x.name ?? 'Sale'), discountSen: Number(x.discountSen) || 0 })),
          }
        : null,
    collectDate: str(d.collectDate) || null,
    collectTime: str(d.collectTime) || null,
    pickupLabel: pickupLabelOf(d),
    notes: str(d.notes),
    paymentStatus:
      d.paymentStatus === 'verified' || d.paymentStatus === 'receipt_uploaded' || d.paymentStatus === 'unpaid'
        ? d.paymentStatus
        : status === 'paid' || status === 'ready' || status === 'collected'
          ? 'verified'
          : 'unpaid',
    receiptPath: str(d.receiptPath) || null,
    receiptUploadedAt: toDate(d.receiptUploadedAt),
    receiptUploads: toNumber(d.receiptUploads) ?? 0,
    accessToken: str(d.accessToken) || null,
    notifications: Array.isArray(d.notifications)
      ? d.notifications
          .filter((n): n is Record<string, unknown> => !!n && typeof n === 'object')
          .map((n) => ({ key: str(n.key), at: str(n.at), ok: n.ok === true, mode: str(n.mode), ...(typeof n.error === 'string' && { error: n.error }) }))
      : [],
    items,
    itemCount: items.reduce((n, i) => n + i.qty, 0),
    estimatedTotal,
    priceToConfirm: d.priceToConfirm === true || items.some((i) => i.unitPrice === null),
    confirmedTotal: toNumber(d.confirmedTotal),
    cancelReason: str(d.cancelReason),
    stockState: stockStateOf(d.stock),
    createdAt,
    statusHistory: Array.isArray(d.statusHistory)
      ? d.statusHistory
          .filter((h): h is Record<string, unknown> => !!h && typeof h === 'object')
          .map((h) => ({ status: str(h.status), at: str(h.at) }))
      : [],
    problems,
  }
}

function pickupLabelOf(d: Record<string, unknown>): string {
  const slot = (d.pickupSlot && typeof d.pickupSlot === 'object' ? d.pickupSlot : {}) as Record<string, unknown>
  const date = str(slot.date) || str(d.collectDate) || null
  const start = str(slot.start) || str(d.collectTime) || null
  return date ? pickupText(date, start, str(slot.end) || null) : ''
}

/** The Live Orders pills. Pending = waiting on payment (or its check). */
export type OrderGroup = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
export const GROUP_STATUSES: Record<OrderGroup, OrderStatus[]> = {
  pending: ['new', 'confirmed', 'awaiting_payment'],
  preparing: ['paid'],
  ready: ['ready'],
  completed: ['collected'],
  cancelled: ['cancelled'],
}
export function groupOf(status: OrderStatus | null): OrderGroup | null {
  if (!status) return null
  return (Object.keys(GROUP_STATUSES) as OrderGroup[]).find((g) => GROUP_STATUSES[g].includes(status)) ?? null
}

export function formatRM(value: number | null): string {
  return value === null ? 'RM —' : `RM ${value.toFixed(2)}`
}

/** "2026-10-12" -> "12 Oct 2026"; anything unparseable is shown as-is. */
export function formatCollectDate(value: string | null): string {
  if (!value) return ''
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return value
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "08:00" -> "8:00 AM"; anything unparseable is shown as-is. */
export function formatCollectTime(value: string | null): string {
  if (!value) return ''
  const m = value.match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return value
  const h = Number(m[1])
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

export function formatCreatedAt(value: Date | null): string {
  if (!value) return ''
  return value.toLocaleString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}
