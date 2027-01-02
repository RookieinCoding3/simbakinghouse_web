import { NextRequest, NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { requireAdmin } from '@/lib/server/adminAuth'
import { writeAudit } from '@/lib/server/audit'
import { Refused, handleRouteError, readJson } from '@/lib/server/http'
import { parsePromo, parsePromotions, PromoError } from '@/lib/promotions/validate'
import { refreshShop } from '@/lib/server/refreshShop'
import { isOnline, readPublicSellUnits } from '@/lib/inventory/catalog'
import { MILLI } from '@/lib/inventory/units'

export const runtime = 'nodejs'

/** Sale events + the products to pick from. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  try {
    const db = getAdminDb()
    const [doc, products, costs] = await Promise.all([db.collection('settings').doc('promotions').get(), db.collection('products').get(), db.collection('productCosts').get()])
    const live = products.docs.filter((d) => d.get('isDeleted') !== true && d.get('status') !== 'archived' && d.get('status') !== 'draft')
    // Latest cost of one base unit; a size costs its share of it.
    const costOf = new Map(costs.docs.map((d) => [d.id, d.get('costPerUnitSen')]))
    return NextResponse.json({
      promos: parsePromotions(doc.exists ? doc.data() : undefined).promos,
      products: live
        .map((d) => ({ id: d.id, name: String(d.get('name') ?? ''), category: String(d.get('category') ?? ''), price: typeof d.get('price') === 'number' ? d.get('price') : null }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      // For the profit check in the editor (admins only, like this route).
      sizes: live.flatMap((d) => {
        const cost = costOf.get(d.id)
        return readPublicSellUnits(d.data())
          .filter((u) => isOnline(u) && u.priceSen !== null)
          .map((u) => ({
            productId: d.id,
            name: String(d.get('name') ?? ''),
            label: u.label,
            priceSen: u.priceSen,
            costSen: typeof cost === 'number' && cost > 0 ? Math.round((cost * u.factorMilli) / MILLI) : null,
          }))
      }),
    })
  } catch (error) {
    return handleRouteError('admin/promotions/get', error)
  }
}

/** Add one sale event (or replace the one with the same id); the rest stay. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  try {
    let promo
    try {
      promo = parsePromo((await readJson(request)).promo, true)!
    } catch (e) {
      throw new Refused(e instanceof PromoError ? e.message : 'Could not read the offer.', 400)
    }
    const db = getAdminDb()
    const ref = db.collection('settings').doc('promotions')
    const promos = await db.runTransaction(async (tx) => {
      const before = await tx.get(ref)
      const kept = parsePromotions(before.exists ? before.data() : undefined).promos.filter((p) => p.id !== promo.id)
      if (kept.length >= 50) throw new Refused('There are already 50 sale events. Delete an old one first.', 409)
      const next = [...kept, promo]
      tx.set(ref, { promos: next, updatedAt: new Date().toISOString(), updatedBy: auth.caller.uid })
      writeAudit(tx, auth.caller, { action: 'promotions.add', entityType: 'settings', entityId: 'promotions', before: { count: kept.length }, after: { id: promo.id, name: promo.name } })
      return next
    })
    refreshShop()
    return NextResponse.json({ ok: true, promos })
  } catch (error) {
    return handleRouteError('admin/promotions/post', error, 'Could not save. Check your connection and try again.')
  }
}

/** Save all sale events (validated; settings/promotions, public read). */
export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response
  try {
    let parsed
    try {
      parsed = parsePromotions(await readJson(request), true)
    } catch (e) {
      throw new Refused(e instanceof PromoError ? e.message : 'Could not read the sale events.', 400)
    }
    const db = getAdminDb()
    const ref = db.collection('settings').doc('promotions')
    await db.runTransaction(async (tx) => {
      const before = await tx.get(ref)
      tx.set(ref, { promos: parsed.promos, updatedAt: new Date().toISOString(), updatedBy: auth.caller.uid })
      writeAudit(tx, auth.caller, {
        action: 'promotions.save',
        entityType: 'settings',
        entityId: 'promotions',
        before: { count: before.exists ? (before.get('promos') ?? []).length : 0 },
        after: { count: parsed.promos.length, live: parsed.promos.filter((p) => p.active).map((p) => p.name) },
      })
    })
    refreshShop()
    return NextResponse.json({ ok: true, promos: parsed.promos })
  } catch (error) {
    return handleRouteError('admin/promotions/put', error, 'Could not save. Check your connection and try again.')
  }
}
