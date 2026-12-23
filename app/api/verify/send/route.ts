import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { normalizeMyPhone } from '@/lib/phone'
import { hitRateLimit } from '@/lib/server/rateLimit'
import { getClientIp, hashIp } from '@/lib/clientIp'
import { hashCode, phoneDocId } from '@/lib/server/phoneVerification'
import { sendTemplate, mockShowsCode, OTP_TTL_MINUTES } from '@/lib/whatsapp'
import { formatRetryAfter } from '@/lib/orderRateLimit'

export const runtime = 'nodejs'

const CODE_TTL_MS = OTP_TTL_MINUTES * 60_000
const RESEND_AFTER_MS = 60_000
const MAX_SENDS_PER_HOUR = 5

/** Sends a 6-digit code to the number on WhatsApp (template sbh_verify_code). */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { phone?: unknown } | null
  const phone = typeof body?.phone === 'string' ? normalizeMyPhone(body.phone) : null
  if (!phone) return NextResponse.json({ error: 'Enter a valid Malaysian mobile number' }, { status: 400 })

  try {
    const ip = await hitRateLimit(`otpip_${hashIp(getClientIp(request)).slice(0, 40)}`, 20, 3600_000)
    if (!ip.ok) return NextResponse.json({ error: `Too many codes requested. Try again in ${formatRetryAfter(ip.retryAfterMs)}.` }, { status: 429 })

    const db = getAdminDb()
    const ref = db.collection('phoneVerifications').doc(phoneDocId(phone))
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
    const now = Date.now()
    const allowed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      const d = snap.data() as { sentAt?: number; windowStart?: number; sends?: number } | undefined
      if (d?.sentAt && now - d.sentAt < RESEND_AFTER_MS) return { ok: false as const, retryAfterMs: RESEND_AFTER_MS - (now - d.sentAt) }
      const fresh = !d?.windowStart || now - d.windowStart >= 3600_000
      const sends = fresh ? 0 : d!.sends ?? 0
      if (sends >= MAX_SENDS_PER_HOUR) return { ok: false as const, retryAfterMs: d!.windowStart! + 3600_000 - now }
      tx.set(ref, {
        codeHash: hashCode(phone, code),
        expiresAt: now + CODE_TTL_MS,
        attempts: 0,
        sentAt: now,
        windowStart: fresh ? now : d!.windowStart,
        sends: sends + 1,
      })
      return { ok: true as const }
    })
    if (!allowed.ok) {
      return NextResponse.json({ error: `Please wait ${formatRetryAfter(allowed.retryAfterMs)} before asking for another code.`, retryAfterMs: allowed.retryAfterMs }, { status: 429 })
    }

    const sent = await sendTemplate(phone, 'otp', [code])
    if (!sent.ok) {
      await ref.delete().catch(() => {})
      if (sent.error === 'not configured') {
        // Live site without a working WhatsApp setup: fail closed.
        return NextResponse.json({ error: "We can't send verification codes right now, so orders can't be placed. Please try again later or message us on WhatsApp." }, { status: 503 })
      }
      return NextResponse.json({ error: "We couldn't send a code to this number on WhatsApp. Check the number and try again." }, { status: 502 })
    }
    return NextResponse.json({
      ok: true,
      resendInMs: RESEND_AFTER_MS,
      expiresInMs: CODE_TTL_MS,
      ...(mockShowsCode() && { devCode: code }),
    })
  } catch (error) {
    console.error('[verify/send] failed:', error)
    return NextResponse.json({ error: 'Something went wrong, please try again' }, { status: 500 })
  }
}
