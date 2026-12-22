import { NextRequest, NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { normalizeMyPhone } from '@/lib/phone'
import { codesMatch, hashCode, phoneDocId, setVerifiedCookie } from '@/lib/server/phoneVerification'

export const runtime = 'nodejs'

const MAX_ATTEMPTS = 5

/** Checks the 6-digit code; on success remembers the number for 30 days. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { phone?: unknown; code?: unknown } | null
  const phone = typeof body?.phone === 'string' ? normalizeMyPhone(body.phone) : null
  const code = typeof body?.code === 'string' ? body.code.replace(/\D/g, '') : ''
  if (!phone || code.length !== 6) return NextResponse.json({ error: 'Enter the 6-digit code' }, { status: 400 })

  try {
    const db = getAdminDb()
    const ref = db.collection('phoneVerifications').doc(phoneDocId(phone))
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      const d = snap.data() as { codeHash?: string; expiresAt?: number; attempts?: number } | undefined
      if (!d?.codeHash || !d.expiresAt || Date.now() > d.expiresAt) return 'expired' as const
      if ((d.attempts ?? 0) >= MAX_ATTEMPTS) return 'locked' as const
      if (!codesMatch(hashCode(phone, code), d.codeHash)) {
        tx.update(ref, { attempts: (d.attempts ?? 0) + 1 })
        return 'wrong' as const
      }
      tx.delete(ref)
      return 'ok' as const
    })
    if (result === 'expired') return NextResponse.json({ error: 'This code has expired. Send a new one.' }, { status: 400 })
    if (result === 'locked') return NextResponse.json({ error: 'Too many wrong codes. Send a new one.' }, { status: 429 })
    if (result === 'wrong') return NextResponse.json({ error: "That code isn't right. Check WhatsApp and try again." }, { status: 400 })

    const response = NextResponse.json({ ok: true, verified: true })
    await setVerifiedCookie(request, response, phone)
    return response
  } catch (error) {
    console.error('[verify/check] failed:', error)
    return NextResponse.json({ error: 'Something went wrong, please try again' }, { status: 500 })
  }
}
