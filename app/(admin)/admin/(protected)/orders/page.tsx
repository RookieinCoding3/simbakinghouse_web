'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import OrderDetail from '@/components/admin/OrderDetail'
import { PaymentChip, StatusChip } from '@/components/admin/OrderChips'
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { cn } from '@/lib/utils/cn'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { recordReads } from '@/lib/admin/readMetrics'
import { testFault } from '@/lib/admin/testHooks'
import { liveDoc, liveQuery, withMoves } from '@/lib/admin/live'
import { refreshShopSoon } from '@/lib/admin/refreshShop'
import { loadCachedOrders, saveCachedOrders } from '@/lib/admin/ordersCache'
import { normalizeOrder, formatRM, GROUP_STATUSES, type AdminOrder, type OrderGroup } from '@/lib/admin/normalizeOrder'
import { normalizeMyPhone, formatMyPhone } from '@/lib/phone'
import { readPickupSettings, afternoonOn, klNow, formatClock } from '@/lib/pickup'
import { darkButton, lineButton } from '@/components/admin/ui'

const PAGE_SIZE = 50

// The five work pills, plus All (newest first) so orders with an old or
// unknown status stay reachable.
type TabKey = OrderGroup | 'all'
const TABS: { key: TabKey; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'preparing', label: 'To pack' },
  { key: 'ready', label: 'Ready' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'all', label: 'All' },
]
const TAB_KEY = 'sbh-admin-orders-tab-v2'

// Covered by the status+createdAt indexes in firestore.indexes.json.
// Work queues (pending, preparing, ready) oldest first; history newest first.
function constraintsFor(tab: TabKey): QueryConstraint[] {
  if (tab === 'all') return [orderBy('createdAt', 'desc')]
  const statuses = GROUP_STATUSES[tab]
  const dir = tab === 'completed' || tab === 'cancelled' ? 'desc' : 'asc'
  return [statuses.length > 1 ? where('status', 'in', statuses) : where('status', '==', statuses[0]), orderBy('createdAt', dir)]
}

function readInitialTab(): TabKey {
  try {
    const t = sessionStorage.getItem(TAB_KEY) as TabKey | null
    if (t && TABS.some((x) => x.key === t)) return t
  } catch {}
  return 'pending'
}

export default function LiveOrdersPage() {
  const { user } = useAdminSession()
  const [tab, setTab] = useState<TabKey>('pending')
  const [livePage, setLivePage] = useState<{ orders: AdminOrder[]; last: QueryDocumentSnapshot | null; full: boolean }>({ orders: [], last: null, full: false })
  const [more, setMore] = useState<{ orders: AdminOrder[]; last: QueryDocumentSnapshot | null; full: boolean } | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [fromCache, setFromCache] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [moved, setMoved] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [wide, setWide] = useState(false)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<{ q: string; orders: AdminOrder[]; scope: string } | null>(null)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const update = () => setWide(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  useEffect(() => setTab(readInitialTab()), [])

  useEffect(() => {
    const on = () => setMoved((n) => n + 1)
    window.addEventListener('sbh-admin-changed', on)
    return () => window.removeEventListener('sbh-admin-changed', on)
  }, [])

  const selectTab = (t: TabKey) => {
    setTab(t)
    setSelected(null)
    setResults(null)
    try {
      sessionStorage.setItem(TAB_KEY, t)
    } catch {}
  }

  useEffect(() => {
    const cached = loadCachedOrders(tab)
    setMore(null)
    setMoreError(false)
    if (cached) {
      setLivePage({ orders: cached, last: null, full: false })
      setFromCache(true)
      setStatus('ready')
    } else {
      setLivePage({ orders: [], last: null, full: false })
      setFromCache(false)
      setStatus('loading')
    }
  }, [tab])

  // Live: new orders and uploaded receipts appear without a refresh.
  useEffect(() => {
    if (!user) return
    if (testFault('orders-query')) {
      setFromCache(false)
      setStatus('error')
      return
    }
    const q = query(collection(db, 'orders'), ...constraintsFor(tab), limit(PAGE_SIZE))
    return liveQuery(
      q,
      (snap) => {
        recordReads(snap.docChanges().length)
        const fresh = snap.docs.map((d) => normalizeOrder(d.id, d.data()))
        setLivePage({ orders: fresh, last: snap.docs[snap.docs.length - 1] ?? null, full: snap.size === PAGE_SIZE })
        setFromCache(false)
        setStatus('ready')
        saveCachedOrders(tab, fresh)
      },
      () => {
        setFromCache(false)
        setStatus('error')
      },
    )
  }, [tab, user, attempt])

  const loadMore = useCallback(async () => {
    const cursor = more?.last ?? livePage.last
    if (!cursor) return
    setLoadingMore(true)
    setMoreError(false)
    try {
      const snap = await getDocs(query(collection(db, 'orders'), ...constraintsFor(tab), startAfter(cursor), limit(PAGE_SIZE)))
      recordReads(snap.size)
      setMore((prev) => ({
        orders: [...(prev?.orders ?? []), ...snap.docs.map((d) => normalizeOrder(d.id, d.data()))],
        last: snap.docs[snap.docs.length - 1] ?? prev?.last ?? null,
        full: snap.size === PAGE_SIZE,
      }))
    } catch {
      setMoreError(true)
    } finally {
      setLoadingMore(false)
    }
  }, [more, livePage.last, tab])

  const orders = useMemo(() => {
    const seen = new Set<string>()
    return withMoves([...livePage.orders, ...(more?.orders ?? [])])
      .filter((o) => (seen.has(o.docId) ? false : (seen.add(o.docId), true)))
      .filter((o) => tab === 'all' || (!!o.status && GROUP_STATUSES[tab].includes(o.status)))
    // `moved`: worked out again when an order is moved from this device.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livePage.orders, more, tab, moved])

  /**
   * Search: last 4 phone digits → every order with them, in every status
   * (so two customers sharing the last 4 are listed side by side, with name
   * and code); an order code → that order; a full number → that customer;
   * anything else → names in the list on screen.
   */
  const runSearch = async (raw: string) => {
    const q = raw.trim()
    if (!q) return setResults(null)
    setSearching(true)
    try {
      const code = q.toUpperCase().match(/^(?:SBH-?)?(\d{1,6})$/)
      if (/^\d{4}$/.test(q)) {
        const snap = await getDocs(query(collection(db, 'orders'), where('phoneLast4', '==', q), limit(50)))
        recordReads(snap.size)
        const list = snap.docs.map((d) => normalizeOrder(d.id, d.data())).sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
        const byCode = await getDoc(doc(db, 'orders', `SBH-${q}`))
        if (byCode.exists() && !list.some((o) => o.docId === byCode.id)) list.unshift(normalizeOrder(byCode.id, byCode.data()))
        setResults({ q, orders: list, scope: `phone ending ${q} (or order SBH-${q})` })
      } else if (normalizeMyPhone(q)) {
        const snap = await getDocs(query(collection(db, 'orders'), where('customerPhone', '==', normalizeMyPhone(q)), limit(50)))
        recordReads(snap.size)
        setResults({ q, orders: snap.docs.map((d) => normalizeOrder(d.id, d.data())), scope: formatMyPhone(normalizeMyPhone(q)!) })
      } else if (code) {
        const id = `SBH-${code[1].padStart(4, '0')}`
        const snap = await getDoc(doc(db, 'orders', id))
        setResults({ q, orders: snap.exists() ? [normalizeOrder(snap.id, snap.data())] : [], scope: id })
      } else {
        const needle = q.toLowerCase()
        setResults({ q, orders: orders.filter((o) => o.customerName.toLowerCase().includes(needle)), scope: `names in ${TABS.find((t) => t.key === tab)!.label}` })
      }
    } catch {
      setResults({ q, orders: [], scope: 'search failed — check your connection' })
    } finally {
      setSearching(false)
    }
  }

  // Search results are a snapshot: after an order moves, look again so its
  // card doesn't keep the old status. (No dependency list: always the
  // latest runSearch.)
  useEffect(() => {
    if (!results) return
    const again = () => void runSearch(results.q)
    window.addEventListener('sbh-admin-changed', again)
    return () => window.removeEventListener('sbh-admin-changed', again)
  })

  const shown = results ? results.orders : orders
  const hasMore = !results && !fromCache && (more ? more.full : livePage.full)
  if (testFault('render-orders')) throw new Error('test fault: orders render')
  // The order being worked on stays open after it moves to another list, so
  // Sim sees its new status and its next step.
  const current = wide ? (selected ?? shown[0]?.docId ?? null) : null

  return (
    <div className={cn(wide && 'grid grid-cols-[minmax(340px,2fr)_3fr] gap-8 items-start')}>
      <div className={cn(wide && 'min-w-0 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto px-1 pt-1')}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-4">
          <h1 className="font-heading text-ink text-2xl md:text-3xl whitespace-nowrap">Live orders</h1>
          <AfternoonToday />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            setSelected(null)
            runSearch(search)
          }}
          className="flex gap-2 mb-3"
          role="search"
        >
          <input
            type="search"
            inputMode="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              if (!e.target.value) setResults(null)
            }}
            placeholder="Last 4 digits, order code or name"
            aria-label="Search orders"
            className="flex-1 min-w-0 bg-white border border-line rounded-xl px-4 min-h-[48px] text-base"
            data-testid="order-search"
          />
          <button type="submit" className={darkButton} disabled={searching}>
            {searching ? '…' : 'Find'}
          </button>
        </form>

        {!results && (
          <div className="-mx-4 px-4 mb-4 overflow-x-auto no-scrollbar" role="tablist" aria-label="Order status">
            <div className="flex gap-2 w-max">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => selectTab(t.key)}
                  className={cn('px-4 min-h-[44px] text-sm font-medium rounded-full whitespace-nowrap transition-colors', tab === t.key ? 'bg-ink text-paper' : 'bg-white border border-line text-ink/75 hover:text-ink')}
                  data-testid={`pill-${t.key}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {results && (
          <div className="flex items-center justify-between mb-3 text-sm">
            <p className="text-muted" data-testid="search-scope">
              {results.orders.length} result{results.orders.length === 1 ? '' : 's'} · {results.scope}
            </p>
            <button
              onClick={() => {
                setSelected(null)
                setResults(null)
                setSearch('')
              }}
              className="underline underline-offset-4 text-ink min-h-[44px]"
            >
              Clear
            </button>
          </div>
        )}

        {fromCache && !results && (
          <p className="text-[13px] text-muted mb-2" aria-live="polite">
            Updating…
          </p>
        )}
        {status === 'loading' && !results && <OrderListSkeleton />}
        {status === 'error' && !results && (
          <div role="alert" className="py-12 text-center space-y-4">
            <p className="text-sm text-ink">Could not load orders.</p>
            <button onClick={() => setAttempt((a) => a + 1)} className={darkButton}>
              Retry
            </button>
          </div>
        )}
        {(status === 'ready' || results) && shown.length === 0 && <p className="text-sm text-muted py-8">{results ? 'No matching orders.' : 'No orders here.'}</p>}

        {(status === 'ready' || results) && shown.length > 0 && (
          <ul className="space-y-2" data-testid="order-list">
            {shown.map((order) => (
              <li key={order.docId}>
                <OrderCard order={order} active={current === order.docId} showStatus={!!results || tab === 'all'} wide={wide} onPick={() => setSelected(order.docId)} />
              </li>
            ))}
          </ul>
        )}

        {status === 'ready' && hasMore && (
          <div className="py-6 text-center">
            {moreError && <p className="text-sm text-[#B42318] mb-2">Could not load more. Try again.</p>}
            <button onClick={loadMore} disabled={loadingMore} className={lineButton}>
              {loadingMore ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
      {wide && (
        <section aria-label="Selected order" className="min-w-0 border-l border-line pl-8" data-testid="order-split-detail">
          {current ? <OrderDetail key={current} docId={current} embedded onStep={() => setSelected(current)} /> : <p className="text-sm text-muted py-8">Choose an order.</p>}
        </section>
      )}
    </div>
  )
}

/** Code, name, full phone, pickup slot, item count, total, payment. */
function OrderCard({ order, active, showStatus, wide, onPick }: { order: AdminOrder; active: boolean; showStatus: boolean; wide: boolean; onPick: () => void }) {
  return (
    <Link
      href={`/admin/orders/${encodeURIComponent(order.docId)}`}
      prefetch={false}
      data-order-id={order.orderId}
      onClick={(e) => {
        if (!wide) return
        e.preventDefault()
        onPick()
      }}
      aria-current={active ? 'true' : undefined}
      className={cn('block border bg-white rounded-2xl p-4 transition-colors', active ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-ink/40')}
      data-testid="order-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 flex-wrap">
            <span className="text-lg font-semibold text-ink tabular-nums" data-testid="card-code">
              {order.orderId}
            </span>
            {showStatus && <StatusChip order={order} />}
            {(order.status === 'new' || order.status === 'confirmed' || order.status === 'awaiting_payment') && <PaymentChip order={order} />}
          </p>
          <p className="text-sm text-ink font-medium truncate" data-testid="card-name">
            {order.customerName}
          </p>
          <p className="text-sm text-ink/80 tabular-nums" data-testid="card-phone">
            {order.customerPhone ? formatMyPhone(order.customerPhone) : '—'}
          </p>
        </div>
        <div className="text-right whitespace-nowrap">
          <p className="text-base font-semibold text-ink">{formatRM(order.confirmedTotal ?? order.estimatedTotal)}</p>
          <p className="text-sm text-muted" data-testid="card-items">
            {order.itemCount} item{order.itemCount === 1 ? '' : 's'}
          </p>
        </div>
      </div>
      {order.pickupLabel && (
        <p className="mt-2 text-sm text-ink" data-testid="card-pickup">
          Pickup {order.pickupLabel}
          {order.fulfilment === 'courier_pickup' && ' · courier'}
        </p>
      )}
    </Link>
  )
}

/** Turns today's afternoon pickup session on or off (times from Store Settings). */
function AfternoonToday() {
  const [on, setOn] = useState<boolean | null>(null)
  const [hours, setHours] = useState('3:00 – 5:30 PM')
  const [busy, setBusy] = useState(false)
  const today = klNow(Date.now()).date
  useEffect(
    () =>
      liveDoc(
        doc(db, 'settings', 'shop'),
        (snap) => {
          const d = snap.data() ?? {}
          const p = readPickupSettings(d.pickup, { opensAt: String(d.shopOpensAt ?? '6:30 AM'), closesAt: String(d.shopClosesAt ?? '1:00 PM') })
          setOn(afternoonOn(p, today))
          setHours(`${formatClock(p.afternoon.start)} – ${formatClock(p.afternoon.end)}`)
        },
        () => setOn(null),
      ),
    [today],
  )
  const toggle = async () => {
    if (on === null) return
    setBusy(true)
    try {
      await setDoc(doc(db, 'settings', 'shop'), { pickup: { afternoonDates: on ? arrayRemove(today) : arrayUnion(today) } }, { merge: true })
      refreshShopSoon()
    } finally {
      setBusy(false)
    }
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!on}
      onClick={toggle}
      disabled={busy || on === null}
      className="flex items-center gap-2 text-[13px] font-medium text-ink min-h-[44px] disabled:opacity-50"
      data-testid="afternoon-today"
    >
      <span className={cn('relative w-10 h-6 rounded-full transition-colors', on ? 'bg-[#1F7A4D]' : 'bg-line')}>
        <span className={cn('absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
      </span>
      <span className="text-left leading-tight whitespace-nowrap">
        Afternoon pickup
        <br />
        <span className="text-muted">today · {hours}</span>
      </span>
    </button>
  )
}

function OrderListSkeleton() {
  return (
    <ul className="space-y-2 animate-pulse" aria-busy="true" aria-label="Loading orders">
      {Array.from({ length: 5 }).map((_, i) => (
        <li key={i} className="h-24 bg-sand/70 rounded-2xl" />
      ))}
    </ul>
  )
}
