'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { adminFetch, AdminApiError } from '@/lib/admin/api'
import { formatCollectDate, formatCollectTime } from '@/lib/admin/normalizeOrder'
import { formatSen } from '@/lib/money'
import { daysLeftText, daysUntil, shortDay } from '@/lib/admin/expiry'
import { formatQty } from '@/lib/inventory/units'
import { cn } from '@/lib/utils/cn'
import { PageSkeleton, notifyAdminChanged } from '@/components/admin/AdminShell'
import { ReceiveBatchDialog, type PickProduct } from '@/components/admin/StockDialogs'

interface QueueOrder {
  docId: string
  orderId: string
  status: string
  customerName: string
  customerPhone: string
  collectDate: string | null
  collectTime: string | null
  fulfilment: string | null
  estimatedTotalSen: number
  confirmedTotalSen: number | null
  priceToConfirm: boolean
  receiptToCheck: boolean
  items: { qty: number; name: string; size: string | null }[]
}

interface Dashboard {
  today: string
  stats: { actionNeeded: number; revenueSen: number; revenueOrders: number; expiringBatches: number; expiredBatches: number; lowOrOut: number }
  queue: QueueOrder[]
  expiring: { productId: string; name: string; unit: string; chilled: boolean; totalMilli: number; batchId: string; qtyMilli: number; expiryDate: string; supplierName: string | null }[]
  low: { productId: string; name: string; unit: string; availableMilli: number; lowAtMilli: number; out: boolean }[]
  products: PickProduct[]
}

type Todo = 'confirm' | 'payment' | 'pack' | 'ready' | 'waiting'
const TODOS: { key: Todo; label: string; empty: string }[] = [
  { key: 'confirm', label: 'To confirm', empty: 'No new orders to confirm.' },
  { key: 'payment', label: 'Payment to check', empty: 'No receipts to check.' },
  { key: 'pack', label: 'To pack', empty: 'Nothing to pack.' },
  { key: 'ready', label: 'Ready for pickup', empty: 'Nothing waiting for pickup.' },
  { key: 'waiting', label: 'Waiting for customer to pay', empty: '' },
]
/** The one next thing an open order needs. */
function todoOf(o: QueueOrder): Todo {
  if (o.status === 'paid') return 'pack'
  if (o.status === 'ready') return 'ready'
  if (o.receiptToCheck) return 'payment'
  return o.status === 'new' ? 'confirm' : 'waiting'
}

export default function AdminDashboard() {
  const { user } = useAdminSession()
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [receiveFor, setReceiveFor] = useState<string | null | undefined>(undefined) // undefined = closed, null = choose product
  const [only, setOnly] = useState<Todo | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(() => {
    adminFetch<Dashboard>('/api/admin/dashboard')
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch((e) => setError(e instanceof AdminApiError ? e.message : 'Could not load the dashboard.'))
  }, [])

  useEffect(() => {
    if (!user) return
    load()
    const t = setInterval(load, 30_000)
    window.addEventListener('sbh-admin-changed', load)
    return () => {
      clearInterval(t)
      window.removeEventListener('sbh-admin-changed', load)
    }
  }, [user, load])

  const step = async (o: QueueOrder, to: string, extra: Record<string, unknown> = {}) => {
    setBusy(o.docId)
    setActionError(null)
    try {
      await adminFetch(`/api/admin/orders/${encodeURIComponent(o.docId)}/transition`, { method: 'POST', body: JSON.stringify({ to, ...extra }) })
      notifyAdminChanged()
      return true
    } catch (e) {
      setActionError(`${o.orderId}: ${e instanceof AdminApiError ? e.message : 'could not update. Try again.'}`)
      return false
    } finally {
      setBusy(null)
    }
  }

  if (error && !data) {
    return (
      <div role="alert" className="py-12 text-center space-y-4">
        <p className="text-sm text-ink">{error}</p>
        <button onClick={load} className="bg-ink text-paper text-xs uppercase tracking-widest px-5 py-3">Retry</button>
      </div>
    )
  }
  if (!data) return <PageSkeleton />
  const { stats } = data

  const byTodo = (k: Todo) => data.queue.filter((o) => todoOf(o) === k)
  const shown = TODOS.filter((t) => (only ? t.key === only : byTodo(t.key).length > 0))
  const small = (labelText: string, value: string, href: string, testId: string, warn = false) => (
    <Link href={href} prefetch={false} className="bg-white border border-line rounded-2xl px-3 py-3 min-h-[76px] hover:border-ink/40" data-testid={testId}>
      <span className="block text-[13px] text-muted">{labelText}</span>
      <span className={cn('block mt-0.5 text-[17px] md:text-xl font-semibold tabular-nums whitespace-nowrap', warn ? 'text-[#B54708]' : 'text-ink')}>{value}</span>
    </Link>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-ink text-2xl md:text-3xl">Today</h1>
          <p className="text-sm text-muted mt-1">
            {new Date(`${data.today}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
          </p>
        </div>
        <button onClick={() => setReceiveFor(null)} className="hidden md:block border border-ink text-ink rounded-xl px-5 min-h-[48px] text-sm font-semibold" data-testid="receive-delivery">
          Receive stock
        </button>
      </div>

      {stats.expiredBatches > 0 && (
        <Link href="/admin/expiry" prefetch={false} className="flex items-center justify-between gap-4 rounded-2xl bg-[#B42318] text-white px-4 py-3 min-h-[56px] text-[15px] font-medium" data-testid="expired-alert">
          {stats.expiredBatches} {stats.expiredBatches === 1 ? 'batch is' : 'batches are'} past the expiry date. Take {stats.expiredBatches === 1 ? 'it' : 'them'} off the shelf.
          <span className="underline underline-offset-4 whitespace-nowrap">See</span>
        </Link>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" role="group" aria-label="Orders to do">
        {TODOS.slice(0, 4).map((t) => {
          const n = byTodo(t.key).length
          const on = only === t.key
          const urgent = n > 0 && t.key !== 'ready'
          return (
            <button
              key={t.key}
              onClick={() => setOnly(on ? null : t.key)}
              aria-pressed={on}
              className={cn('text-left rounded-2xl border px-4 py-3 min-h-[92px] transition-colors', on ? 'bg-ink border-ink text-paper' : 'bg-white border-line text-ink hover:border-ink/40')}
              data-testid={`todo-${t.key}`}
            >
              <span className={cn('block text-3xl font-semibold tabular-nums', !on && (urgent ? 'text-[#B42318]' : n === 0 && 'text-ink/35'))}>{n}</span>
              <span className="block mt-1 text-sm font-medium">{t.label}</span>
            </button>
          )
        })}
      </div>

      {actionError && <p role="alert" className="text-sm text-[#B42318]">{actionError}</p>}

      <div className="grid lg:grid-cols-[3fr_2fr] gap-6 items-start">
        <div className="space-y-6" data-testid="fulfilment-queue">
          {data.queue.length === 0 && !only && <p className="text-[15px] text-muted bg-white border border-line rounded-2xl p-5">No open orders. New ones show up here by themselves.</p>}
          {shown.map((t) => (
            <section key={t.key} aria-labelledby={`q-${t.key}`} className="space-y-3">
              <div className="flex items-center justify-between min-h-[28px]">
                <h2 id={`q-${t.key}`} className="text-base font-semibold text-ink">{t.label}</h2>
                {only && <button onClick={() => setOnly(null)} className="text-sm underline underline-offset-4 text-ink min-h-[44px] px-1">Show all</button>}
              </div>
              {byTodo(t.key).length === 0 && <p className="text-[15px] text-muted bg-white border border-line rounded-2xl p-5">{t.empty}</p>}
              {byTodo(t.key).map((o) => (
                <QueueCard key={o.docId} order={o} todo={t.key} busy={busy === o.docId} onStep={step} />
              ))}
            </section>
          ))}
        </div>

        <aside className="space-y-4">
          <div className="grid grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-3">
            {small('Sales today', formatSen(stats.revenueSen), '/admin/reports', 'stat-revenue')}
            {small('Expiring', String(stats.expiringBatches), '/admin/expiry', 'stat-expiring', stats.expiringBatches > 0)}
            {small('Low or out', String(stats.lowOrOut), '/admin/stock?filter=low', 'stat-low', stats.lowOrOut > 0)}
          </div>
          <section aria-labelledby="exp-title" className="bg-white border border-line rounded-2xl p-4" data-testid="expiring-list">
            <h2 id="exp-title" className="text-sm font-semibold text-ink mb-3">Expiring soon</h2>
            {data.expiring.length === 0 ? (
              <p className="text-sm text-muted">Nothing expires in the next 14 days.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.expiring.slice(0, 5).map((b) => {
                  const d = daysUntil(b.expiryDate, data.today)
                  return (
                    <li key={b.batchId} className="py-2.5 text-sm flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block text-ink truncate">{b.name}</span>
                        <span className="block text-xs text-muted">
                          {formatQty(b.qtyMilli, b.unit)}, {shortDay(b.expiryDate)}
                        </span>
                      </span>
                      <span className={cn('text-xs font-semibold whitespace-nowrap', d <= 3 ? 'text-[#B42318]' : 'text-[#B54708]')}>{daysLeftText(d)}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            <Link href="/admin/expiry" prefetch={false} className="mt-2 inline-flex min-h-[44px] items-center text-sm underline underline-offset-4 text-ink">See all expiry dates</Link>
          </section>

          <section aria-labelledby="low-title" className="bg-white border border-line rounded-2xl p-4" data-testid="low-list">
            <h2 id="low-title" className="text-sm font-semibold text-ink mb-3">Low stock</h2>
            {data.low.length === 0 ? (
              <p className="text-sm text-muted">Nothing below its level.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.low.slice(0, 5).map((r) => (
                  <li key={r.productId} className="py-2 flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="block text-ink truncate">{r.name}</span>
                      <span className={cn('block text-xs', r.out ? 'text-[#B42318]' : 'text-[#B54708]')}>
                        {r.out ? 'Out of stock' : `${formatQty(r.availableMilli, r.unit)} left`}
                      </span>
                    </span>
                    <button onClick={() => setReceiveFor(r.productId)} className="border border-ink rounded-lg px-3 min-h-[44px] text-xs font-semibold whitespace-nowrap">
                      Receive
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {receiveFor !== undefined && (
        <ReceiveBatchDialog
          products={data.products}
          initialProductId={receiveFor ?? undefined}
          suppliers={[...new Set(data.expiring.map((e) => e.supplierName).filter((s): s is string => !!s))]}
          onClose={() => setReceiveFor(undefined)}
          onDone={() => {
            setReceiveFor(undefined)
            load()
          }}
        />
      )}
    </div>
  )
}

/** One open order with one big button: its next step. */
function QueueCard({ order: o, todo, busy, onStep }: { order: QueueOrder; todo: Todo; busy: boolean; onStep: (o: QueueOrder, to: string) => void }) {
  const [asking, setAsking] = useState(false)
  const href = `/admin/orders/${encodeURIComponent(o.docId)}`
  const needsPrice = o.priceToConfirm && o.confirmedTotalSen === null
  const main = 'w-full rounded-xl px-4 min-h-[52px] inline-flex items-center justify-center text-[15px] font-semibold disabled:opacity-50'
  return (
    <article className={cn('bg-white border border-line rounded-2xl p-4 space-y-3', todo === 'waiting' && 'opacity-80')} data-testid="queue-order">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold text-ink">
            <Link href={href} className="underline-offset-2 hover:underline">{o.orderId}</Link>
          </p>
          <p className="text-[15px] text-ink truncate">{o.customerName}</p>
          {(o.collectDate || o.collectTime) && (
            <p className="text-sm text-muted">
              Pickup {formatCollectDate(o.collectDate)} {formatCollectTime(o.collectTime)}
              {o.fulfilment === 'courier_pickup' && ', courier'}
            </p>
          )}
        </div>
        <p className="text-base font-semibold text-ink whitespace-nowrap tabular-nums">
          {formatSen(o.confirmedTotalSen ?? o.estimatedTotalSen)}
          {needsPrice && <span className="block text-xs text-[#B42318] text-right">+ to price</span>}
        </p>
      </div>
      <ul className="text-[15px] text-ink/85 space-y-0.5">
        {o.items.map((i, k) => (
          <li key={k}>
            {i.qty} × {i.name}
            {i.size && <span className="text-muted"> ({i.size})</span>}
          </li>
        ))}
      </ul>
      {(todo === 'confirm' || todo === 'payment') && (
        <Link href={href} className={cn(main, 'bg-[#1F7A4D] text-white')} data-testid="queue-check-payment">
          {needsPrice ? 'Price & accept' : todo === 'confirm' ? 'Confirm order' : 'Check payment'}
        </Link>
      )}
      {todo === 'waiting' && (
        <Link href={href} className={cn(main, 'border border-line text-ink')} data-testid="queue-check-payment">
          Open order
        </Link>
      )}
      {todo === 'pack' && (
        <button disabled={busy} onClick={() => onStep(o, 'ready')} className={cn(main, 'bg-[#1F7A4D] text-white')} data-testid="queue-ready">
          {busy ? 'Saving…' : 'Packed, tell the customer'}
        </button>
      )}
      {todo === 'ready' &&
        (asking ? (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setAsking(false)} className={cn(main, 'border border-line text-ink')}>Not yet</button>
            <button disabled={busy} onClick={() => onStep(o, 'collected')} className={cn(main, 'bg-ink text-paper')} data-testid="queue-collected">
              {busy ? 'Saving…' : 'Yes, collected'}
            </button>
          </div>
        ) : (
          <button onClick={() => setAsking(true)} className={cn(main, 'border border-ink text-ink')} data-testid="queue-collected-ask">
            Collected without scanning
          </button>
        ))}
    </article>
  )
}
