import { NextRequest, NextResponse, after } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { getAdminStorage } from '@/lib/firebase/admin'
import { loadOrderForCustomer } from '@/lib/server/orderAccess'
import { paymentDue } from '@/lib/orderPublicView'
import { sniffImage, storageFileResponse } from '@/lib/server/images'
import { hitRateLimit } from '@/lib/server/rateLimit'
import { getClientIp, hashIp } from '@/lib/clientIp'
import { pushToOwners } from '@/lib/server/ownerPush'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Phones' photos are shrunk in the browser first (well under 1 MB); this
// also stays under Vercel's 4.5 MB request body limit.
const MAX_BYTES = 4 * 1024 * 1024
const MAX_UPLOADS = 10

/** The customer's uploaded receipt (for their own order page). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  const found = await loadOrderForCustomer(orderId, request.nextUrl.searchParams.get('t'), null).catch(() => null)
  if (!found?.order.receiptPath) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  try {
    return await storageFileResponse(getAdminStorage().bucket().file(found.order.receiptPath))
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
}

/** Upload (or replace) the payment receipt: multipart form, fields t + file. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  try {
    const form = await request.formData().catch(() => null)
    const token = form?.get('t')
    const file = form?.get('file')
    const found = await loadOrderForCustomer(orderId, typeof token === 'string' ? token : null, null)
    if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const { order, ref } = found
    if (!paymentDue(order)) {
      return NextResponse.json({ error: order.status === 'cancelled' ? 'This order was cancelled.' : order.status === 'new' ? 'Please wait for us to confirm this order before paying.' : 'Payment for this order is already verified.' }, { status: 409 })
    }

    const limit = await hitRateLimit(`rcpt_${hashIp(getClientIp(request)).slice(0, 40)}`, 30, 3600_000)
    if (!limit.ok) return NextResponse.json({ error: 'Too many uploads. Please try again later.' }, { status: 429 })
    const uploads = Number((order as unknown as Record<string, unknown>).receiptUploads) || 0
    if (uploads >= MAX_UPLOADS) return NextResponse.json({ error: 'Too many receipts for this order. Please contact us on WhatsApp.' }, { status: 429 })

    if (!(file instanceof Blob) || file.size === 0) return NextResponse.json({ error: 'Choose a photo of your receipt.' }, { status: 400 })
    if (file.size > MAX_BYTES) return NextResponse.json({ error: 'That photo is too large. Try a screenshot instead.' }, { status: 413 })
    const buf = Buffer.from(await file.arrayBuffer())
    const kind = sniffImage(buf)
    if (!kind) return NextResponse.json({ error: 'Upload a photo or screenshot (JPG, PNG or WebP).' }, { status: 415 })

    const bucket = getAdminStorage().bucket()
    const now = new Date()
    const path = `private/receipt_${orderId}_${now.getTime()}.${kind.ext}`
    await bucket.file(path).save(buf, { contentType: kind.contentType, resumable: false, metadata: { cacheControl: 'private, no-store' } })

    await ref.update({
      paymentStatus: 'receipt_uploaded',
      receiptPath: path,
      receiptUploadedAt: now.toISOString(),
      receiptUploads: FieldValue.increment(1),
      updatedAt: now.toISOString(),
    })
    // The replaced receipt isn't needed any more.
    if (order.receiptPath && order.receiptPath !== path) await bucket.file(order.receiptPath).delete().catch(() => {})

    after(() => pushToOwners({ title: `Receipt for ${orderId}`, body: 'Check the payment, then verify it.', path: `/admin/orders/${orderId}`, tag: `${orderId}:receipt` }))
    return NextResponse.json({ ok: true, receiptUploadedAt: now.toISOString() })
  } catch (error) {
    console.error('[orders/receipt] upload failed:', error)
    return NextResponse.json({ error: 'Upload failed. Check your connection and try again.' }, { status: 500 })
  }
}
