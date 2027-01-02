'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { adminFetch, AdminApiError } from '@/lib/admin/api'
import { EXPIRY_ON, clearanceOffer, costOf, daysLeftText, daysUntil, groupByExpiry, shortDay, suggestedPercent, type ExpiryGroupKey, type ExpiryItem } from '@/lib/admin/expiry'
import { formatQty } from '@/lib/inventory/units'
import { formatSen } from '@/lib/money'
import { badgeFor, promoUnitPrice } from '@/lib/promotions/engine'
import type { SaleEventPromo } from '@/lib/promotions/types'
import { thumb } from '@/lib/admin/thumb'
import { cn } from '@/lib/utils/cn'
import { PageSkeleton, notifyAdminChanged } from '@/components/admin/AdminShell'
import { Dialog, ReceiveBatchDialog } from '@/components/admin/StockDialogs'

interface Row {
  id: string
  name: string
  code: string
  category: string
  unit: string
  imageUrl: string
  sellPriceSen: number | null
  batches: { id: string; qtyMilli: number; expiryDate: string | null; supplierName: string | null; unitCostSen: number | null }[]
}

const GROUPS: { key: ExpiryGroupKey; title: string; hint: string; tone: string }[] = [
  { key: 'expired', title: 'Past the date', hint: 'Take these off the shelf now.', tone: 'text-[#B42318]' },
  { key: 'week', title: 'Within 7 days', hint: 'Sell these first, or put them on offer.', tone: 'text-[#B54708]' },
  { key: 'month', title: 'In 8 to 30 days', hint: 'A small offer now sells them in time.', tone: 'text-ink' },
  { key: 'later', title: 'In 1 to 3 months', hint: 'Nothing to do yet.', tone: 'text-ink' },
]

/** Expiry dates: what to take off, what to sell first, what can wait. */
export default function ExpiryPage() {
  if (!EXPIRY_ON) redirect('/admin/stock')
  return <Expiry />
}

function Expiry() {
  const { user } = useAdminSession()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [promos, setPromos] = useState<SaleEventPromo[]>([])
  const [today, setToday] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [offerFor, setOfferFor] = useState<ExpiryItem | null>(null)
  const [removing, setRemoving] = useState<ExpiryItem | null>(null)
  const [receiving, setReceiving] = useState(false)

  const load = useCallback(() => {
    Promise.all([adminFetch<{ today: string; rows: Row[] }>('/api/admin/inventory'), adminFetch<{ promos: SaleEventPromo[] }>('/api/admin/promotions')])
      .then(([s, p]) => {
        setToday(s.today)
        setRows(s.rows)
        setPromos(p.promos)
        setError(null)
      })
      .catch((e) => setError(e instanceof AdminApiError ? e.message : 'Could not load expiry dates.'))
  }, [])
  useEffect(() => {
    if (user) load()
  }, [user, load])

  const items = useMemo<ExpiryItem[]>(
    () =>
      (rows ?? []).flatMap((r) =>
        r.batches.flatMap((b) =>
          b.expiryDate
            ? [{ batchId: b.id, productId: r.id, name: r.name, unit: r.unit, imageUrl: r.imageUrl, qtyMilli: b.qtyMilli, expiryDate: b.expiryDate, supplierName: b.supplierName, unitCostSen: b.unitCostSen, sellPriceSen: r.sellPriceSen }]
            : [],
        ),
      ),
    [rows],
  )
  const groups = useMemo(() => groupByExpiry(items, today || '1970-01-01'), [items, today])
  const undated = (rows ?? []).filter((r) => r.batches.some((b) => !b.expiryDate))

  if (error && !rows) {
    return (
      <div role="alert" className="py-12 text-center space-y-4">
        <p className="text-sm text-ink">{error}</p>
        <button onClick={load} className="bg-ink text-paper rounded-xl px-5 min-h-[48px] text-sm font-semibold">Try again</button>
      </div>
    )
  }
  if (!rows) return <PageSkeleton />

  const urgent = [...groups.expired, ...groups.week, ...groups.month]
  const atRisk = costOf(urgent)
  const finish = (message: string) => {
    setOfferFor(null)
    setRemoving(null)
    setReceiving(false)
    setDone(message)
    notifyAdminChanged()
    load()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-ink text-2xl md:text-3xl">Expiry dates</h1>
          <p className="text-sm text-muted mt-1" data-testid="expiry-summary">
            {items.length === 0 ? 'No dates to watch yet.' : urgent.length === 0 ? 'Nothing expires in the next 30 days.' : `${urgent.length} to look at in the next 30 days${atRisk > 0 ? `, ${formatSen(atRisk)} at cost` : ''}.`}
          </p>
        </div>
        <button onClick={() => setReceiving(true)} className="bg-ink text-paper rounded-xl px-5 min-h-[48px] text-sm font-semibold" data-testid="expiry-receive">
          Add stock with a date
        </button>
      </div>

      {done && <p role="status" className="text-sm text-[#1F5E3B] bg-[#E7F3EC] rounded-xl px-4 py-3">{done}</p>}

      {items.length === 0 && (
        <div className="bg-white border border-line rounded-2xl p-6 space-y-2" data-testid="expiry-empty">
          <p className="text-base font-semibold text-ink">Start with one delivery</p>
          <p className="text-sm text-muted max-w-[56ch]">Next time stock arrives, tap “Add stock with a date” and type the expiry date on the pack. This page then tells you what to sell first and what to take off the shelf.</p>
        </div>
      )}

      {GROUPS.map((g) =>
        groups[g.key].length === 0 ? null : (
          <section key={g.key} aria-labelledby={`exp-${g.key}`} data-testid={`expiry-${g.key}`}>
            <div className="mb-2 flex items-baseline gap-x-3 flex-wrap">
              <h2 id={`exp-${g.key}`} className={cn('text-base font-semibold', g.tone)}>
                {g.title} ({groups[g.key].length})
              </h2>
              <p className="text-sm text-muted">{g.hint}</p>
            </div>
            <ul className="bg-white border border-line rounded-2xl divide-y divide-line">
              {groups[g.key].map((i) => (
                <ExpiryRow key={i.batchId} item={i} today={today} group={g.key} promos={promos} onOffer={() => setOfferFor(i)} onRemove={() => setRemoving(i)} />
              ))}
            </ul>
          </section>
        ),
      )}

      {undated.length > 0 && (
        <p className="text-sm text-muted">
          {undated.length} product{undated.length === 1 ? ' has' : 's have'} stock with no expiry date.{' '}
          <Link href="/admin/stock" className="text-ink underline underline-offset-4">See stock</Link>
        </p>
      )}

      {offerFor && <OfferDialog item={offerFor} today={today} onClose={() => setOfferFor(null)} onDone={finish} />}
      {removing && <RemoveDialog item={removing} onClose={() => setRemoving(null)} onDone={finish} />}
      {receiving && (
        <ReceiveBatchDialog
          products={rows.map((r) => ({ id: r.id, name: r.name, code: r.code, unit: r.unit, category: r.category }))}
          suppliers={[...new Set(items.map((i) => i.supplierName).filter((s): s is string => !!s))]}
          onClose={() => setReceiving(false)}
          onDone={() => finish('Stock added.')}
        />
      )}
    </div>
  )
}

function ExpiryRow({ item, today, group, promos, onOffer, onRemove }: { item: ExpiryItem; today: string; group: ExpiryGroupKey; promos: SaleEventPromo[]; onOffer: () => void; onRemove: () => void }) {
  const offer = badgeFor(item.productId, promos, today)
  const left = daysUntil(item.expiryDate, today)
  const button = 'rounded-xl px-4 min-h-[48px] text-sm font-semibold whitespace-nowrap flex-1 sm:flex-none'
  return (
    <li className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4" data-testid="expiry-row" data-product={item.productId}>
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- already a small cached copy */}
        <img src={thumb(item.imageUrl || '/images/placeholder-product.jpg')} width={48} height={48} loading="lazy" decoding="async" alt="" className="w-12 h-12 rounded-lg object-cover border border-line flex-shrink-0" />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-ink">{item.name}</p>
          <p className="text-sm text-muted">
            {formatQty(item.qtyMilli, item.unit)}, {shortDay(item.expiryDate, true)}
            {item.supplierName && `, from ${item.supplierName}`}
          </p>
          <p className={cn('text-sm font-medium', left < 0 ? 'text-[#B42318]' : left <= 7 ? 'text-[#B54708]' : 'text-ink/80')}>
            {daysLeftText(left)}
            {offer?.discountPercent ? <span className="text-[#1F5E3B]">, on offer at {offer.discountPercent}% off</span> : null}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        {group !== 'expired' && !offer?.discountPercent && item.sellPriceSen !== null && (
          <button onClick={onOffer} className={cn(button, group === 'later' ? 'border border-line text-ink' : 'bg-ink text-paper')} data-testid="expiry-offer">
            Put on offer
          </button>
        )}
        <button onClick={onRemove} className={cn(button, group === 'expired' ? 'bg-[#B42318] text-white' : 'border border-line text-ink')} data-testid="expiry-remove">
          Take off shelf
        </button>
      </div>
    </li>
  )
}

function OfferDialog({ item, today, onClose, onDone }: { item: ExpiryItem; today: string; onClose: () => void; onDone: (m: string) => void }) {
  const [percent, setPercent] = useState(suggestedPercent(daysUntil(item.expiryDate, today)))
  const [id] = useState(() => `promo_${Date.now().toString(36)}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const price = item.sellPriceSen ?? 0
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await adminFetch('/api/admin/promotions', { method: 'POST', body: JSON.stringify({ promo: clearanceOffer(item, percent, today, id) }) })
      onDone(`${item.name} is now ${percent}% off until ${shortDay(item.expiryDate)}.`)
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'Could not save. Check your connection and try again.')
      setBusy(false)
    }
  }
  return (
    <Dialog title="Put on offer" onClose={onClose} testId="offer-dialog">
      <div className="space-y-5">
        <p className="text-[15px] text-ink">
          {item.name}: {formatQty(item.qtyMilli, item.unit)}, last day {shortDay(item.expiryDate)}.
        </p>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="How much off">
          {[10, 20, 30, 50].map((p) => (
            <button key={p} onClick={() => setPercent(p)} aria-pressed={percent === p} className={cn('min-h-[56px] rounded-xl text-base font-semibold border', percent === p ? 'bg-ink text-paper border-ink' : 'bg-white text-ink border-line')}>
              {p}%
            </button>
          ))}
        </div>
        <p className="text-lg text-ink tabular-nums" data-testid="offer-price">
          <span className="line-through text-muted">{formatSen(price)}</span> <strong>{formatSen(promoUnitPrice(price, percent))}</strong>
        </p>
        <p className="text-sm text-muted">Every {item.name} on the website gets this price, newer stock too. It goes back to normal after {shortDay(item.expiryDate)}. You can stop it any time in Sale Events.</p>
        {error && <p role="alert" className="text-sm text-[#B42318]">{error}</p>}
        <button onClick={save} disabled={busy} className="w-full bg-[#1F7A4D] text-white rounded-xl min-h-[56px] text-base font-semibold disabled:opacity-50" data-testid="offer-save">
          {busy ? 'Saving…' : `Start ${percent}% off`}
        </button>
      </div>
    </Dialog>
  )
}

function RemoveDialog({ item, onClose, onDone }: { item: ExpiryItem; onClose: () => void; onDone: (m: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await adminFetch('/api/admin/inventory/adjust', { method: 'POST', body: JSON.stringify({ mode: 'wastage', batchId: item.batchId, qtyMilli: item.qtyMilli, reason: 'expired' }) })
      onDone(`${item.name}: ${formatQty(item.qtyMilli, item.unit)} taken off the shelf.`)
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'Could not save. Check your connection and try again.')
      setBusy(false)
    }
  }
  return (
    <Dialog title="Take off shelf" onClose={onClose} testId="remove-dialog">
      <div className="space-y-5">
        <p className="text-[15px] text-ink">
          Take all {formatQty(item.qtyMilli, item.unit)} of {item.name} ({shortDay(item.expiryDate, true)}) out of stock?
        </p>
        <p className="text-sm text-muted">
          The website stops counting it. To take off only some, use Adjust in <Link href="/admin/stock" className="text-ink underline underline-offset-4">Stock &amp; Batches</Link>.
        </p>
        {error && <p role="alert" className="text-sm text-[#B42318]">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button onClick={onClose} className="border border-line rounded-xl min-h-[56px] text-base font-semibold text-ink">Keep it</button>
          <button onClick={save} disabled={busy} className="bg-[#B42318] text-white rounded-xl min-h-[56px] text-base font-semibold disabled:opacity-50" data-testid="remove-save">
            {busy ? 'Saving…' : 'Take off'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
