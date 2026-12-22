'use client'

import { doc, getDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { isProductVisible, mapDocumentToProduct } from '@/lib/firebase/products'
import { onlineUnits, productAvailability } from '@/lib/productView'
import type { Product, PublicSellUnit } from '@/types/product'

export interface ReorderLine {
  productId: string
  sellUnitId?: string
  sellUnitLabel?: string
  name: string
  qty: number
}

export interface ReorderPlan {
  add: { product: Product; unit: PublicSellUnit; qty: number }[]
  /** Lines that can't be ordered now, with why (shown at checkout). */
  unavailable: { name: string; reason: string }[]
}

/**
 * Reads today's product, price and stock for each line of an old order
 * (public reads only) and splits it into what can go back in the cart and
 * what can't. Prices come from the product now, not the old order.
 */
export async function planReorder(lines: ReorderLine[]): Promise<ReorderPlan> {
  const plan: ReorderPlan = { add: [], unavailable: [] }
  await Promise.all(
    lines.map(async (line) => {
      const label = line.sellUnitLabel ? `${line.name} (${line.sellUnitLabel})` : line.name
      try {
        const [snap, cat] = await Promise.all([getDoc(doc(db, 'products', line.productId)), getDoc(doc(db, 'publicCatalog', line.productId))])
        if (!snap.exists() || !isProductVisible(snap.data())) return void plan.unavailable.push({ name: label, reason: 'no longer sold' })
        const a = cat.exists() ? cat.data().availability : undefined
        const product: Product = {
          ...mapDocumentToProduct(snap.id, snap.data()),
          ...(a === 'in_stock' || a === 'low' || a === 'out' || a === 'ask_us' ? { availability: a } : {}),
        }
        if (!productAvailability(product).sellable) return void plan.unavailable.push({ name: label, reason: 'out of stock' })
        const units = onlineUnits(product)
        const unit = line.sellUnitId ? units.find((u) => u.id === line.sellUnitId) : units[0]
        if (!unit) return void plan.unavailable.push({ name: label, reason: 'size no longer sold online' })
        plan.add.push({ product, unit, qty: line.qty })
      } catch {
        plan.unavailable.push({ name: label, reason: 'could not be checked' })
      }
    }),
  )
  return plan
}

const NOTICE_KEY = 'sbh_reorder_notice'

export interface ReorderNotice {
  orderId: string
  added: number
  unavailable: { name: string; reason: string }[]
}

export function saveReorderNotice(n: ReorderNotice) {
  try {
    sessionStorage.setItem(NOTICE_KEY, JSON.stringify(n))
  } catch {}
}

export function takeReorderNotice(): ReorderNotice | null {
  try {
    const raw = sessionStorage.getItem(NOTICE_KEY)
    sessionStorage.removeItem(NOTICE_KEY)
    return raw ? (JSON.parse(raw) as ReorderNotice) : null
  } catch {
    return null
  }
}
