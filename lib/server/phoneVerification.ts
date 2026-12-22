import crypto from 'crypto'
import { SignJWT, jwtVerify } from 'jose'
import type { NextRequest, NextResponse } from 'next/server'
import { getServerSecret } from '@/lib/serverSecret'

// A verified WhatsApp number is remembered in a signed, httpOnly cookie for
// 30 days, so a repeat customer isn't asked for a code on every order. It
// holds up to 3 numbers (a family sharing one phone or laptop).
export const VERIFIED_COOKIE = 'sbh_pv'
const MAX_AGE_S = 30 * 24 * 3600
const MAX_PHONES = 3

function key(): Uint8Array {
  return crypto.createHash('sha256').update(`phone-verified:${getServerSecret()}`).digest()
}

export async function readVerifiedPhones(request: NextRequest): Promise<string[]> {
  const raw = request.cookies.get(VERIFIED_COOKIE)?.value
  if (!raw) return []
  try {
    const { payload } = await jwtVerify(raw, key(), { algorithms: ['HS256'] })
    return Array.isArray(payload.phones) ? payload.phones.filter((p): p is string => typeof p === 'string') : []
  } catch {
    return []
  }
}

export async function isPhoneVerified(request: NextRequest, phone: string): Promise<boolean> {
  return (await readVerifiedPhones(request)).includes(phone)
}

/** Adds `phone` to the cookie (newest first) and renews it for 30 days. */
export async function setVerifiedCookie(request: NextRequest, response: NextResponse, phone: string) {
  const phones = [phone, ...(await readVerifiedPhones(request)).filter((p) => p !== phone)].slice(0, MAX_PHONES)
  const jwt = await new SignJWT({ phones })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(key())
  response.cookies.set(VERIFIED_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' && !process.env.ALLOW_INSECURE_COOKIES,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_S,
  })
}

/** Firestore doc id for a phone's pending code: never the raw number. */
export function phoneDocId(phone: string): string {
  return crypto.createHmac('sha256', getServerSecret()).update(`otp:${phone}`).digest('hex').slice(0, 40)
}

export function hashCode(phone: string, code: string): string {
  return crypto.createHmac('sha256', getServerSecret()).update(`otp-code:${phone}:${code}`).digest('hex')
}

export function codesMatch(a: string, b: string): boolean {
  return a.length === b.length && crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}
