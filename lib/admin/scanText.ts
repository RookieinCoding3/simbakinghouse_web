/** "SBH-0123" from a scanned pickup QR / bag tag (or an order link). */
export function orderIdFromScan(text: string): string | null {
  const m = text.trim().toUpperCase().match(/SBH-\d{4,}/)
  return m ? m[0] : null
}

/** The secret half of a customer's pickup QR ("SBH-0123.<code>"), or null
 *  for a bag tag or typed order code. */
export function pickupCodeFromScan(text: string): string | null {
  return text.trim().match(/SBH-\d{4,}\.([0-9a-f]{20})$/i)?.[1].toLowerCase() ?? null
}
