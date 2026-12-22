// Malaysian mobile numbers, normalised to 60XXXXXXXXX (E.164 without the
// "+") throughout orders, WhatsApp sends and wa.me links. Mobile only:
// 01X-XXX XXXX (10 digits), or 011-XXXX XXXX (11 digits).

const MY_MOBILE = /^601(1\d{8}|[02-9]\d{7})$/

function digitsToNormalized(raw: string): string | null {
  const trimmed = raw.trim()
  const digits = trimmed.replace(/[^\d]/g, '')
  if (!digits) return null
  if (trimmed.startsWith('+')) return digits.startsWith('60') ? digits : null
  if (digits.startsWith('60')) return digits
  if (digits.startsWith('0')) return `60${digits.slice(1)}`
  return null
}

/**
 * Accepts "012-345 6789", "0123456789", "+60123456789", "60123456789" and
 * returns 60123456789, or null if it isn't a Malaysian mobile number.
 */
export function normalizeMyPhone(raw: string): string | null {
  const n = digitsToNormalized(raw)
  return n && MY_MOBILE.test(n) ? n : null
}

/** What's wrong with a number as it's being typed ('' = nothing yet / fine). */
export function phoneProblem(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  if (/[^\d\s\-+()]/.test(t)) return 'Use numbers only, e.g. 012-345 6789'
  if (normalizeMyPhone(t)) return ''
  const n = digitsToNormalized(t)
  if (!n || !n.startsWith('601')) return 'Enter a Malaysian mobile number starting with 01'
  const expected = n.startsWith('6011') ? 12 : 11
  if (n.length < expected) return `Incomplete number: ${expected - n.length} more digit${expected - n.length === 1 ? '' : 's'}`
  return 'Too many digits for a Malaysian mobile number'
}

/** 60123456789 → "+60 12-345 6789"; 601123456789 → "+60 11-2345 6789". */
export function formatMyPhone(normalized: string): string {
  const rest = normalized.replace(/^60/, '')
  const prefix = rest.slice(0, 2)
  const body = rest.slice(2)
  const split = body.length === 8 ? 4 : 3
  return `+60 ${prefix}-${body.slice(0, split)} ${body.slice(split)}`
}

export function lastFourDigits(phone: string): string {
  return phone.slice(-4)
}
