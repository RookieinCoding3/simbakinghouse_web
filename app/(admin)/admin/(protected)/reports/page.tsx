'use client'

import { useEffect, useState } from 'react'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { adminFetch, AdminApiError } from '@/lib/admin/api'
import { shortDay } from '@/lib/admin/expiry'
import { formatSen } from '@/lib/money'
import type { SalesReport } from '@/lib/server/salesReport'
import { cn } from '@/lib/utils/cn'
import { PageSkeleton } from '@/components/admin/AdminShell'

interface Data {
  length: number
  report: SalesReport
  wastage: { costSen: number; items: { name: string; costSen: number; times: number }[] }
}
const LENGTHS = [7, 30, 90]
const CARD = 'bg-white border border-line rounded-2xl p-4 md:p-5'

/** Sales from website orders, by the day the payment was confirmed. */
export default function ReportsPage() {
  const { user } = useAdminSession()
  const [length, setLength] = useState(7)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!user) return
    let current = true
    setError(null)
    adminFetch<Data>(`/api/admin/reports?days=${length}`)
      .then((d) => current && setData(d))
      .catch((e) => current && setError(e instanceof AdminApiError ? e.message : 'Could not load the sales report.'))
    return () => {
      current = false
    }
  }, [user, length, attempt])

  useEffect(() => {
    const again = () => setAttempt((a) => a + 1)
    window.addEventListener('sbh-admin-changed', again)
    return () => window.removeEventListener('sbh-admin-changed', again)
  }, [])

  if (!data && !error) return <PageSkeleton />
  const r = data?.report
  const loading = !!data && data.length !== length && !error

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-ink text-2xl md:text-3xl">Sales report</h1>
          <p className="text-sm text-muted mt-1">Website orders, counted on the day you confirmed the payment.</p>
        </div>
        <div className="flex gap-1 bg-sand rounded-xl p-1" role="group" aria-label="Period">
          {LENGTHS.map((n) => (
            <button key={n} onClick={() => setLength(n)} aria-pressed={length === n} className={cn('px-4 min-h-[44px] rounded-lg text-sm font-medium', length === n ? 'bg-white text-ink shadow-sm' : 'text-ink/70')} data-testid={`period-${n}`}>
              {n} days
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="space-y-3">
          <p className="text-sm text-ink">{error}</p>
          <button onClick={() => setAttempt((n) => n + 1)} className="bg-ink text-paper rounded-xl px-5 min-h-[48px] text-sm font-semibold">Try again</button>
        </div>
      )}

      {r && data && !error && (
        <div className={cn('space-y-5 transition-opacity', loading && 'opacity-50')} aria-busy={loading}>
          <section className={CARD} aria-label="Sales">
            <p className="text-sm text-muted">Sales, last {data.length} days</p>
            <p className="mt-1 text-4xl font-semibold text-ink tabular-nums" data-testid="report-total">{formatSen(r.totalSen)}</p>
            <p className="mt-1 text-sm text-ink/80">{compare(r, data.length)}</p>
            <DayBars days={r.days} />
          </section>

          <dl className="grid grid-cols-3 gap-3">
            {(
              [
                ['Orders', String(r.orders)],
                ['Average order', formatSen(r.averageSen)],
                ['Items sold', String(r.itemsSold)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className={cn(CARD, 'px-3')}>
                <dt className="text-[13px] text-muted">{k}</dt>
                <dd className="mt-1 text-lg md:text-2xl font-semibold text-ink tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="grid lg:grid-cols-2 gap-5 items-start">
            <section className={CARD} aria-labelledby="top-title" data-testid="report-top">
              <h2 id="top-title" className="text-base font-semibold text-ink">Best sellers</h2>
              {r.top.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No paid orders in this period yet.</p>
              ) : (
                <ol className="mt-3 divide-y divide-line">
                  {r.top.map((p) => (
                    <li key={p.productId} className="py-2.5 flex items-baseline justify-between gap-4 text-[15px]">
                      <span className="text-ink">{p.name}</span>
                      <span className="whitespace-nowrap tabular-nums text-ink">
                        <span className="text-muted text-sm mr-3">{p.qty} sold</span>
                        {formatSen(p.totalSen)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {r.discountSen > 0 && <p className="mt-2 text-sm text-muted">Product amounts are before offers.</p>}
            </section>

            <div className="space-y-5">
              <section className={CARD} aria-labelledby="offers-title">
                <h2 id="offers-title" className="text-base font-semibold text-ink">Offers used</h2>
                {r.offers.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">No offers used in this period.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-line">
                    {r.offers.map((o) => (
                      <li key={o.name} className="py-2.5 flex items-baseline justify-between gap-4 text-[15px] text-ink">
                        <span>{o.name}</span>
                        <span className="whitespace-nowrap tabular-nums text-sm text-muted">
                          {o.orders} order{o.orders === 1 ? '' : 's'}, {formatSen(o.discountSen)} off
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className={CARD} aria-labelledby="lost-title" data-testid="report-wastage">
                <h2 id="lost-title" className="text-base font-semibold text-ink">Taken off the shelf</h2>
                {data.wastage.items.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">Nothing expired or damaged in this period.</p>
                ) : (
                  <>
                    <p className="mt-1 text-sm text-muted">Expired or damaged stock, {formatSen(data.wastage.costSen)} at cost.</p>
                    <ul className="mt-2 divide-y divide-line">
                      {data.wastage.items.map((w) => (
                        <li key={w.name} className="py-2.5 flex justify-between gap-4 text-[15px] text-ink">
                          <span>{w.name}</span>
                          <span className="tabular-nums whitespace-nowrap">{w.costSen > 0 ? formatSen(w.costSen) : 'no cost entered'}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function compare(r: SalesReport, length: number): string {
  if (r.previous.totalSen === 0) return `No sales in the ${length} days before to compare with.`
  const diff = r.totalSen - r.previous.totalSen
  if (diff === 0) return `Same as the ${length} days before.`
  return `${formatSen(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than the ${length} days before.`
}

/** One bar per day (per week for 90 days). Tap or hover a bar for its day. */
function DayBars({ days }: { days: SalesReport['days'] }) {
  const [picked, setPicked] = useState<number | null>(null)
  useEffect(() => setPicked(null), [days])
  const bars =
    days.length <= 30
      ? days.map((d) => ({ label: shortDay(d.day), totalSen: d.totalSen, orders: d.orders }))
      : // Weeks counted back from today, so the last bar is always a full one.
        Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(Math.max(0, days.length - (i + 1) * 7), days.length - i * 7))
          .reverse()
          .map((w) => ({ label: `${shortDay(w[0].day)} to ${shortDay(w[w.length - 1].day)}`, totalSen: w.reduce((s, d) => s + d.totalSen, 0), orders: w.reduce((s, d) => s + d.orders, 0) }))
  const max = Math.max(...bars.map((b) => b.totalSen))
  if (max === 0) return null
  const best = bars.findIndex((b) => b.totalSen === max)
  const shown = bars[picked ?? best]
  return (
    <figure className="mt-5">
      <figcaption className="text-sm text-ink tabular-nums min-h-[1.5rem]" aria-live="polite">
        <span className="text-muted">{picked === null ? 'Best: ' : ''}{shown.label}</span> {formatSen(shown.totalSen)}, {shown.orders} order{shown.orders === 1 ? '' : 's'}
      </figcaption>
      <div className="mt-2 flex items-end gap-[2px] h-36 border-b border-line" onPointerLeave={() => setPicked(null)} data-testid="day-bars">
        {bars.map((b, i) => (
          <button
            key={b.label}
            type="button"
            onPointerEnter={() => setPicked(i)}
            onFocus={() => setPicked(i)}
            onClick={() => setPicked(i)}
            aria-label={`${b.label}: ${formatSen(b.totalSen)}, ${b.orders} orders`}
            className="flex-1 min-w-0 h-full flex items-end justify-center outline-none focus-visible:bg-sand"
          >
            <span className={cn('block w-full max-w-[24px] rounded-t', picked !== null && picked !== i ? 'bg-[#1F7A4D]/45' : 'bg-[#1F7A4D]')} style={{ height: b.totalSen ? `max(3px, ${(b.totalSen / max) * 100}%)` : 0 }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px] text-muted" aria-hidden="true">
        <span>{shortDay(days[0].day)}</span>
        <span>{shortDay(days[days.length - 1].day)}</span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer min-h-[44px] inline-flex items-center text-ink underline underline-offset-4">See the numbers</summary>
        <table className="w-full mt-1 tabular-nums">
          <thead>
            <tr className="text-left text-muted">
              <th className="font-normal py-1">{days.length <= 30 ? 'Day' : 'Week'}</th>
              <th className="font-normal text-right">Orders</th>
              <th className="font-normal text-right">Sales</th>
            </tr>
          </thead>
          <tbody>
            {[...bars].reverse().map((b) => (
              <tr key={b.label} className="border-t border-line">
                <td className="py-1.5">{b.label}</td>
                <td className="text-right">{b.orders}</td>
                <td className="text-right">{formatSen(b.totalSen)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
