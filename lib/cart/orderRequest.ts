// One code per order attempt, kept until the order is known to be made, so
// pressing "Place order" again after a lost answer (or a reload) can't make a
// second order. A different bag, person or time is a different order.
const KEY = 'sbh_order_request_v1'
const KEEP_MS = 24 * 3600_000

/** Only a fingerprint is kept, not the customer's details. */
function fingerprint(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`
}

function newCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('')
}

export function orderRequestId(details: unknown): string {
  const print = fingerprint(JSON.stringify(details))
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id: string; print: string; at: number } | null
    if (saved?.print === print && Date.now() - saved.at < KEEP_MS) return saved.id
    const id = newCode()
    localStorage.setItem(KEY, JSON.stringify({ id, print, at: Date.now() }))
    return id
  } catch {
    return newCode()
  }
}

export function forgetOrderRequest() {
  try {
    localStorage.removeItem(KEY)
  } catch {}
}
