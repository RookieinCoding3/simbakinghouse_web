import type { AdminOrder } from './normalizeOrder'

// Last-seen first page of each orders tab, so reopening the admin paints
// rows immediately (stale-while-revalidate) instead of waiting for auth
// restore + the Firestore handshake. Display fields only — no phone
// numbers, notes or order-link tokens — and wiped on sign-out (see AdminSession).
const KEY = 'sbh-admin-orders-cache-v2'

type Cached = Omit<AdminOrder, 'createdAt' | 'customerPhone' | 'notes' | 'accessToken' | 'receiptUploadedAt'> & { createdAt: string | null; receiptUploadedAt: string | null }

function readAll(): Record<string, Cached[]> {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Record<string, Cached[]>) : {}
  } catch {
    return {}
  }
}

export function loadCachedOrders(tab: string): AdminOrder[] | null {
  const list = readAll()[tab]
  if (!Array.isArray(list)) return null
  return list.map((o) => ({
    ...o,
    customerPhone: '',
    notes: '',
    accessToken: null,
    createdAt: o.createdAt ? new Date(o.createdAt) : null,
    receiptUploadedAt: o.receiptUploadedAt ? new Date(o.receiptUploadedAt) : null,
  }))
}

export function saveCachedOrders(tab: string, orders: AdminOrder[]) {
  try {
    const all = readAll()
    all[tab] = orders.map(({ customerPhone: _p, notes: _n, accessToken: _t, createdAt, receiptUploadedAt, ...rest }) => ({
      ...rest,
      createdAt: createdAt ? createdAt.toISOString() : null,
      receiptUploadedAt: receiptUploadedAt ? receiptUploadedAt.toISOString() : null,
    }))
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage full/blocked: just no instant paint next time.
  }
}

export function clearCachedOrders() {
  try {
    localStorage.removeItem(KEY)
  } catch {}
}
