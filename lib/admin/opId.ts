/** A fresh id for one save, so repeating it (double tap) changes nothing. */
export function newOpId(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
