import { NextRequest, NextResponse } from 'next/server'
import { normalizeMyPhone } from '@/lib/phone'
import { isPhoneVerified } from '@/lib/server/phoneVerification'
import { phoneVerificationRequired } from '@/lib/whatsapp'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Is a code needed at checkout, and is this number already verified on
 *  this device (cookie)? Says nothing about any other number. */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('phone')
  const phone = raw ? normalizeMyPhone(raw) : null
  return NextResponse.json(
    { required: phoneVerificationRequired(), verified: phone ? await isPhoneVerified(request, phone) : false },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
