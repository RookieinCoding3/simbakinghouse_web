import { NextResponse, type NextRequest } from 'next/server'

/** Scheduled jobs answer only to Vercel's own caller (Authorization: Bearer
 *  CRON_SECRET). Returns the refusal, or null when the call is allowed. */
export function refuseCron(request: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET is not configured' }, { status: 500 })
  if (request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return null
}
