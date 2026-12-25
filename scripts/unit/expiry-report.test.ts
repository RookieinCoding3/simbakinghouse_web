// Expiry groups, the clearing offer, and the sales report's arithmetic.
import { clearanceOffer, costOf, daysLeftText, groupByExpiry, suggestedPercent, type ExpiryItem } from '../../lib/admin/expiry'
import { parsePromo } from '../../lib/promotions/validate'
import { isLive } from '../../lib/promotions/engine'
import { buildSalesReport, paidAt } from '../../lib/server/salesReport'
import { test, eq, ok, done } from './harness'

const T = '2026-12-28'
const item = (batchId: string, expiryDate: string, over: Partial<ExpiryItem> = {}): ExpiryItem => ({ batchId, productId: `p-${batchId}`, name: batchId, unit: 'pc', imageUrl: '', qtyMilli: 2000, expiryDate, supplierName: null, unitCostSen: 150, sellPriceSen: 500, ...over })

test('groups: the last day is still good; edges at 7, 30 and 90 days', () => {
  const g = groupByExpiry([item('later', '2027-03-28'), item('far', '2027-03-29'), item('m2', '2027-01-27'), item('l1', '2027-01-28'), item('m1', '2027-01-05'), item('w7', '2027-01-04'), item('w0', T), item('old', '2026-12-27')], T)
  eq(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.map((i) => i.batchId)])), { expired: ['old'], week: ['w0', 'w7'], month: ['m1', 'm2'], later: ['l1', 'later'] })
  eq([-3, -1, 0, 1, 6].map(daysLeftText), ['3 days past', 'Expired yesterday', 'Last day today', '1 day left', '6 days left'])
  eq(costOf([item('a', T), item('b', T, { unitCostSen: null }), item('c', T, { qtyMilli: 500 })]), 375)
})

test('the offer passes the server check, is live to its last day and then stops', () => {
  const o = clearanceOffer(item('x', '2027-01-02', { name: 'A'.repeat(100) }), suggestedPercent(5), T, 'promo_x')
  const flat = (x: object) => Object.entries(x).map(([k, v]) => `${k}=${JSON.stringify(v)}`).sort()
  const saved = parsePromo(o, true)!
  eq([flat({ ...saved, badgeConfig: 0 }), flat(saved.badgeConfig!)], [flat({ ...o, badgeConfig: 0 }), flat(o.badgeConfig!)])
  ok(isLive(o, T) && isLive(o, '2027-01-02') && !isLive(o, '2027-01-03'), 'dates')
  eq([0, 7, 8, 14, 15, 30, 31].map(suggestedPercent), [50, 50, 30, 30, 20, 20, 10])
})

test('sales count on the Malaysian day the payment was confirmed', () => {
  const line = (productId: string, qty: number, unitPriceSen: number) => ({ productId, name: productId, qty, unitPriceSen })
  const orders = [
    // 17:00 UTC on the 27th is 1 AM on the 28th in Penang.
    { status: 'collected', paymentVerifiedAt: '2026-12-27T17:00:00.000Z', confirmedTotalSen: 900, items: [line('flour', 2, 500)], promo: { totalDiscountSen: 100, discounts: [{ promoId: 'a', name: 'Ten off', discountSen: 100 }] } },
    { status: 'paid', paymentVerifiedAt: '2026-12-22T01:00:00.000Z', confirmedTotalSen: 300, items: [line('yeast', 1, 300)] },
    { status: 'ready', paymentVerifiedAt: '2026-12-20T01:00:00.000Z', confirmedTotalSen: 700, items: [line('yeast', 9, 300)] }, // the week before
    { status: 'cancelled', paymentVerifiedAt: '2026-12-28T01:00:00.000Z', confirmedTotalSen: 5000, items: [line('flour', 10, 500)] },
    { status: 'confirmed', confirmedTotalSen: 5000, statusHistory: [{ status: 'confirmed', at: '2026-12-28T01:00:00.000Z' }] },
    { status: 'completed', confirmedTotal: 4.5, statusHistory: [{ status: 'new', at: '2026-12-01T00:00:00.000Z' }, { status: 'completed', at: '2026-12-28T02:00:00.000Z' }] }, // before "paid" existed
    { status: 'paid', statusHistory: 'broken' },
  ]
  const r = buildSalesReport(orders, T, 7)
  eq([r.days.length, r.days[0].day, r.days[6]], [7, '2026-12-22', { day: T, totalSen: 1350, orders: 2 }])
  eq([r.totalSen, r.orders, r.averageSen, r.itemsSold, r.discountSen, r.previous], [1650, 3, 550, 3, 100, { totalSen: 700, orders: 1 }])
  eq(r.top.map((t) => [t.name, t.qty, t.totalSen]), [['flour', 2, 1000], ['yeast', 1, 300]])
  eq(r.offers, [{ name: 'Ten off', orders: 1, discountSen: 100 }])
  eq(paidAt({ status: 'awaiting_payment', paymentVerifiedAt: '2026-12-28T01:00:00.000Z' }), null)
})

done()
