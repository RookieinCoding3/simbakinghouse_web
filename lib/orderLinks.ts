'use client'

// This browser's order links: orderId → access token, so a customer who
// placed an order here can reopen its page (and the checkout can send them
// straight to it) without digging through WhatsApp.
const KEY = 'sbh_orders_v1'
const MAX = 20
// Orders known to be finished, so the shop pages stop asking about them.
const CLOSED_KEY = 'sbh_orders_closed_v1'

function read(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export function saveOrderToken(orderId: string, token: string) {
  try {
    const all = { [orderId]: token, ...read() }
    all[orderId] = token
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(0, MAX))))
  } catch {
    // Storage blocked: the link in WhatsApp still works.
  }
}

export function savedOrderToken(orderId: string): string | null {
  const t = read()[orderId]
  return typeof t === 'string' ? t : null
}

function readClosed(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** Every order link saved in this browser. */
export function savedOrders(): { orderId: string; token: string; closed: boolean }[] {
  const closed = new Set(readClosed())
  return Object.entries(read())
    .filter(([, token]) => typeof token === 'string')
    .map(([orderId, token]) => ({ orderId, token, closed: closed.has(orderId) }))
}

export function markOrderClosed(orderId: string) {
  try {
    const closed = readClosed()
    if (!closed.includes(orderId)) localStorage.setItem(CLOSED_KEY, JSON.stringify([orderId, ...closed].slice(0, MAX * 2)))
  } catch {
    // Storage blocked: it is simply checked again next time.
  }
}

export function orderPath(orderId: string, token: string | null | undefined, extra = ''): string {
  const q = [token ? `t=${encodeURIComponent(token)}` : '', extra].filter(Boolean).join('&')
  return `/order/${encodeURIComponent(orderId)}${q ? `?${q}` : ''}`
}
