// 'awaiting_payment' is set by the SBH Inventory iPad app (Request payment).
export type OrderStatus = 'new' | 'confirmed' | 'awaiting_payment' | 'paid' | 'ready' | 'collected' | 'cancelled'
// New orders are 'pickup' or 'courier_pickup' (the customer books Grab /
// Lalamove). 'delivery' is kept so older orders still read.
export type Fulfilment = 'pickup' | 'courier_pickup' | 'delivery'

/** Stock held by the SBH Inventory iPad app for this order (it, not the
 *  web admin, moves such an order through its steps). */
export interface PickupSlotRecord {
  date: string
  start: string
  end: string
  session: 'morning' | 'afternoon'
  label: string
}

export interface InventoryHold {
  state: 'reserved' | 'collected' | 'released'
  locationId: string
  lines: { productId: string; qtyMilli: number }[]
}

export interface OrderItem {
  productId: string
  name: string
  qty: number
  /** RM float, kept for older readers. New orders also carry unitPriceSen. */
  unitPriceSnapshot: number | null
  // Added with sell units (Phase 2); absent on older orders.
  sellUnitId?: string
  sellUnitLabel?: string
  factorMilli?: number
  baseQtyMilli?: number
  unitPriceSen?: number | null
}

/** What this order holds or took from stock. Absent = never touched stock
 *  (every order placed before Phase 2, and orders of unmanaged products). */
export interface OrderStock {
  state: 'reserved' | 'deducted' | 'released'
  lines: { productId: string; qtyMilli: number }[]
}

export interface StatusHistoryEntry {
  status: OrderStatus
  at: string // ISO timestamp
}

/** Firestore shape, as written by app/api/orders. */
export interface OrderPromo {
  subtotalSen: number
  totalDiscountSen: number
  discounts: { promoId: string; name: string; type: string; discountSen: number }[]
}

/** Payment, separate from the order's status (which the iPad also moves):
 *  unpaid → receipt_uploaded (customer) → verified (Sim). Missing on orders
 *  placed before in-site payment: read as unpaid. */
export type PaymentStatus = 'unpaid' | 'receipt_uploaded' | 'verified'

export interface Order {
  /** Also the human-readable Order Code (SBH-0001…): one sequential counter,
   *  so it is unique, and it is the Firestore document id. */
  orderId: string
  status: OrderStatus
  paymentStatus?: PaymentStatus
  /** Unguessable, in the customer's order links (?t=). Orders placed before
   *  it existed are opened with the phone's last 4 digits instead. */
  accessToken?: string
  /** Private Storage path of the customer's payment receipt (never public;
   *  shown through short-lived signed URLs). */
  receiptPath?: string
  receiptUploadedAt?: string
  paymentVerifiedAt?: string
  /** WhatsApp messages sent for this order (lib/server/orderNotifications). */
  notifications?: { key: string; at: string; ok: boolean; mode: string; messageId?: string; error?: string }[]
  /** Sale-event discounts applied by the server (estimatedTotal is after them). */
  promo?: OrderPromo
  /** Firebase Auth uid, when the order was placed while signed in. Null for
   *  guest checkout — guest checkout keeps working unchanged either way. */
  userId?: string | null
  customerName: string
  customerPhone: string // 60XXXXXXXXX
  phoneLast4: string
  fulfilment: Fulfilment
  /** Courier booking details, for 'courier_pickup'. */
  courierNote?: string
  collectDate: string | null // YYYY-MM-DD
  collectTime: string | null // HH:MM (the slot start, for orders with a pickupSlot)
  /** The pickup slot chosen at checkout (lib/pickup.ts). Absent on orders
   *  placed before slots existed: they only have collectDate/collectTime. */
  pickupSlot?: PickupSlotRecord
  notes: string
  items: OrderItem[]
  // Display only — computed from items at write time. NEVER the authoritative
  // charge. The real amount the customer pays is confirmedTotal, set by the
  // owner in admin (Phase 4). Do not use estimatedTotal anywhere a charge is
  // decided or displayed as final.
  estimatedTotal: number
  estimatedTotalSen?: number
  /** True when at least one line is "Ask for price" (unitPriceSnapshot
   *  null): estimatedTotal leaves those lines out, so the owner must set
   *  the price before confirming. Missing on orders written before this. */
  priceToConfirm?: boolean
  confirmedTotal: number | null
  stock?: OrderStock
  inv?: InventoryHold
  cancelReason?: string
  createdAt: string
  updatedAt: string
  statusHistory: StatusHistoryEntry[]
}

/** What GET /api/orders/[orderId] returns to the customer holding the
 *  order link — never the full phone number or anything the order page
 *  doesn't show. */
export interface PublicOrderView {
  orderId: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  fulfilment: Fulfilment
  courierNote?: string
  /** Customer's name, for "Hi Mei Ling" (they typed it themselves). */
  customerName: string
  pickup: { date: string | null; start: string | null; end: string | null; label: string }
  items: OrderItem[]
  /** What to pay: the confirmed total if Sim set one, else the order total. */
  total: number
  discounts: { name: string; discountSen: number }[]
  /** Older orders with "Ask for price" lines, waiting for Sim's total. */
  awaitingTotal: boolean
  /** Placed; Sim hasn't confirmed it yet, so there is nothing to pay. */
  awaitingConfirmation: boolean
  /** The secret half of the pickup QR (only while the order is ready). */
  pickupCode?: string
  /** Payment is still to be made (QR + receipt upload shown). */
  paymentDue: boolean
  /** A DuitNow QR is set up in Store Settings. */
  qrAvailable: boolean
  receiptUrl?: string
  receiptUploadedAt?: string
  cancelReason?: string
  createdAt: string
}
