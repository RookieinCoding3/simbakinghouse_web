import { checkProfit, type ProfitSize } from '../../lib/promotions/profit'
import type { SaleEventPromo } from '../../lib/promotions/types'
import { test, eq, ok, done } from './harness'

const S = (productId: string, priceSen: number, costSen: number | null, label = '1 pc'): ProfitSize => ({ productId, name: productId, label, priceSen, costSen })
const badge = (productIds: string[], discountPercent?: number): SaleEventPromo => ({ id: 'b', name: 'b', active: true, type: 'PRODUCT_BADGE', badgeConfig: { badgeTextEn: 'X', badgeColor: 'red', productIds, discountPercent } })
const mix = (eligibleProductIds: string[], requiredQty: number, bundlePriceSen: number): SaleEventPromo => ({ id: 'm', name: 'm', active: true, type: 'MIX_AND_MATCH', mixMatchConfig: { eligibleProductIds, requiredQty, bundlePriceSen, promptTextEn: '', promptTextZh: '' } })
const spend = (minSpendSen: number, discountSen: number): SaleEventPromo => ({ id: 's', name: 's', active: true, type: 'SPEND_THRESHOLD', thresholdConfig: { minSpendSen, discountSen, upsellThresholdSen: 0 } })

test('10% off a RM100 item that costs RM70 gives away exactly a third: still ok', () => {
  const r = checkProfit(badge(['a'], 10), [S('a', 10000, 7000)])!
  eq([r.normalSen, r.afterSen, r.level], [3000, 2000, 'ok'])
  ok(Math.abs(r.givenAway - 1 / 3) < 1e-9, 'a third')
})

test('a bigger % is thin, then a loss', () => {
  eq(checkProfit(badge(['a'], 11), [S('a', 10000, 7000)])!.level, 'thin')
  eq(checkProfit(badge(['a'], 30), [S('a', 10000, 7000)])!.level, 'thin', 'zero profit is not a loss')
  eq(checkProfit(badge(['a'], 31), [S('a', 10000, 7000)])!.level, 'loss')
})

test('shows the worst product in the offer, by size, and ignores others', () => {
  const r = checkProfit(badge(['a', 'b'], 10), [S('a', 1000, 300), S('b', 1000, 950, 'small'), S('b', 2000, 1000, 'big'), S('c', 1000, 2000)])!
  eq([r.subject, r.afterSen, r.level], ['b, small', -50, 'loss'])
})

test('mix & match: the dearest-to-buy mix decides', () => {
  const r = checkProfit(mix(['a', 'b'], 3, 2500), [S('a', 1000, 600), S('b', 1000, 900)])!
  eq([r.subject, r.normalSen, r.afterSen, r.level], ['3 × b, 1 pc', 300, -200, 'loss'])
})

test('mix & match: never counted above the list price, like the engine', () => {
  const r = checkProfit(mix(['a', 'b'], 3, 2500), [S('a', 500, 400), S('b', 500, 400)])!
  eq([r.normalSen, r.afterSen, r.givenAway], [300, 300, 0])
})

test('no mix of the pool leaves less than the check says', () => {
  const sizes = [S('a', 900, 500), S('b', 1200, 1000), S('c', 400, 350)]
  const bundle = 2600
  let least = Infinity
  for (const x of sizes) for (const y of sizes) for (const z of sizes) {
    const price = x.priceSen + y.priceSen + z.priceSen
    least = Math.min(least, Math.min(price, bundle) - (x.costSen! + y.costSen! + z.costSen!))
  }
  eq(checkProfit(mix(['a', 'b', 'c'], 3, bundle), sizes)!.afterSen, least)
})

test('spend & save: middle margin of the shop at the minimum spend', () => {
  const r = checkProfit(spend(30000, 1000), [S('a', 1000, 900), S('b', 1000, 800), S('c', 1000, 500)])!
  eq([r.normalSen, r.afterSen, r.level], [6000, 5000, 'ok'])
  eq(checkProfit(spend(5000, 1000), [S('b', 1000, 800)])!.level, 'thin')
})

test('missing costs are listed once, and nothing is made up', () => {
  eq(checkProfit(badge(['a', 'b'], 10), [S('a', 1000, 300), S('b', 1000, null), S('b', 2000, null, 'big')])!.missingCost, ['b'])
  eq(checkProfit(badge(['b'], 10), [S('b', 1000, null)]), null)
  eq(checkProfit(badge(['a']), [S('a', 1000, 300)]), null, 'badge only')
  eq(checkProfit(mix(['a'], 0, 100), [S('a', 1000, 300)]), null, 'unfinished form')
})

done()
