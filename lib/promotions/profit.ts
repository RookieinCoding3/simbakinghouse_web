import { promoUnitPrice } from './engine'
import type { SaleEventPromo } from './types'

// What an offer leaves the shop, in sen, checked while Sim is still editing
// it. Admin only: costs must never reach the storefront.

export interface ProfitSize {
  productId: string
  name: string
  label: string
  priceSen: number
  /** Cost of ONE of this size. Null = no cost entered yet. */
  costSen: number | null
}

export type ProfitLevel = 'ok' | 'thin' | 'loss'

export interface ProfitCheck {
  level: ProfitLevel
  /** The case shown: the worst one, or a typical basket for Spend & save. */
  subject: string
  normalSen: number
  afterSen: number
  /** Share of the normal profit given away, 0..1+ (1 when there was none). */
  givenAway: number
  /** Products in the offer with no cost, so not checked. */
  missingCost: string[]
}

/** More than a third of the profit given away is "thin". */
export const MAX_GIVEN_AWAY = 1 / 3

type Costed = ProfitSize & { costSen: number }

function result(subject: string, normalSen: number, afterSen: number, missingCost: string[]): ProfitCheck {
  const givenAway = normalSen > 0 ? (normalSen - afterSen) / normalSen : normalSen === afterSen ? 0 : 1
  const level: ProfitLevel = afterSen < 0 ? 'loss' : givenAway > MAX_GIVEN_AWAY + 1e-9 ? 'thin' : 'ok'
  return { level, subject, normalSen, afterSen, givenAway, missingCost }
}

/**
 * Null when there is nothing to check: a badge with no % off, an unfinished
 * form, or no product in the offer has a cost (see `missingCost` otherwise).
 */
export function checkProfit(promo: SaleEventPromo, sizes: ProfitSize[]): ProfitCheck | null {
  const inOffer = (ids: string[]) => sizes.filter((s) => ids.includes(s.productId))
  const costed = (list: ProfitSize[]) => list.filter((s): s is Costed => s.costSen !== null)
  const missing = (list: ProfitSize[]) => [...new Set(list.filter((s) => s.costSen === null).map((s) => s.name))]
  const title = (s: ProfitSize) => `${s.name}, ${s.label}`

  /** The least profit left; on a tie, the biggest share given away. */
  const worst = (cases: ProfitCheck[]) => cases.sort((a, b) => a.afterSen - b.afterSen || b.givenAway - a.givenAway)[0] ?? null

  if (promo.type === 'PRODUCT_BADGE' && promo.badgeConfig) {
    const pct = promo.badgeConfig.discountPercent
    if (!pct || pct > 100) return null
    const list = inOffer(promo.badgeConfig.productIds)
    return worst(costed(list).map((s) => result(title(s), s.priceSen - s.costSen, promoUnitPrice(s.priceSen, pct) - s.costSen, missing(list))))
  }

  if (promo.type === 'MIX_AND_MATCH' && promo.mixMatchConfig) {
    const { eligibleProductIds, requiredQty: n, bundlePriceSen } = promo.mixMatchConfig
    if (n < 2 || bundlePriceSen <= 0) return null
    const list = inOffer(eligibleProductIds)
    // The least any mix can leave is the same as taking one size n times,
    // and the engine never charges more than the list price.
    return worst(costed(list).map((s) => result(`${n} × ${title(s)}`, n * (s.priceSen - s.costSen), Math.min(bundlePriceSen, n * s.priceSen) - n * s.costSen, missing(list))))
  }

  if (promo.type === 'SPEND_THRESHOLD' && promo.thresholdConfig) {
    const { minSpendSen, discountSen } = promo.thresholdConfig
    if (minSpendSen <= 0 || discountSen <= 0) return null
    // The basket can be anything, so use the middle margin of the shop.
    const margins = costed(sizes).filter((s) => s.priceSen > 0).map((s) => (s.priceSen - s.costSen) / s.priceSen).sort((a, b) => a - b)
    if (margins.length === 0) return null
    const mid = margins.length >> 1
    const margin = margins.length % 2 ? margins[mid] : (margins[mid - 1] + margins[mid]) / 2
    const normal = Math.round(minSpendSen * margin)
    return result('A typical basket at the minimum spend', normal, normal - discountSen, missing(sizes))
  }
  return null
}
