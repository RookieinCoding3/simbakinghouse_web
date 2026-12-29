import { NextRequest, NextResponse } from 'next/server'
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin'
import { refuseCron } from '@/lib/server/cronAuth'

// Keeps the promise in /privacy: orders older than 12 months are deleted,
// with their payment receipts. Called once a day by Vercel (vercel.json).
export const runtime = 'nodejs'

const RETENTION_DAYS = 365
const BATCH_SIZE = 400 // Firestore batch writes cap at 500; leaves headroom

export async function GET(request: NextRequest) {
  const refused = refuseCron(request)
  if (refused) return refused

  try {
    const db = getAdminDb()
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - RETENTION_DAYS)
    const cutoffIso = cutoff.toISOString()

    let totalDeleted = 0
    // Loop in case there are more than BATCH_SIZE eligible orders — each
    // pass deletes what it finds and re-queries, since a delete removes
    // matching docs from the next query's result set.
    for (;;) {
      const snap = await db
        .collection('orders')
        .where('createdAt', '<', cutoffIso)
        .limit(BATCH_SIZE)
        .get()

      if (snap.empty) break

      // Payment receipts go with their order (Privacy Notice: 12 months).
      const bucket = getAdminStorage().bucket()
      await Promise.all(
        snap.docs.map((doc) => {
          const path = doc.get('receiptPath')
          return typeof path === 'string' && path.startsWith('private/receipt_') ? bucket.file(path).delete().catch(() => {}) : null
        })
      )
      const batch = db.batch()
      snap.docs.forEach((doc) => batch.delete(doc.ref))
      await batch.commit()
      totalDeleted += snap.size

      if (snap.size < BATCH_SIZE) break
    }

    // Codes that stop a repeated order (lib/server/orderRequest.ts) are only
    // needed for a day.
    const old = await db.collection('orderRequests').where('at', '<', new Date(Date.now() - 7 * 86400_000).toISOString()).limit(BATCH_SIZE).get()
    if (!old.empty) {
      const batch = db.batch()
      old.docs.forEach((doc) => batch.delete(doc.ref))
      await batch.commit()
    }

    return NextResponse.json({ deleted: totalDeleted, cutoff: cutoffIso })
  } catch (error) {
    console.error('[cron/cleanup-orders] failed:', error)
    return NextResponse.json({ error: 'Cleanup failed' }, { status: 500 })
  }
}
