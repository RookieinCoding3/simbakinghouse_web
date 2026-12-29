'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import QRCode from 'qrcode'
import { doc } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { auth } from '@/lib/firebase/auth'
import { buildAdminWhatsAppLink } from '@/lib/waLinks'
import { manualOrderText, type OrderMessage } from '@/lib/orderMessages'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { liveDoc, noteMoved, reconnect } from '@/lib/admin/live'
import { recordReads } from '@/lib/admin/readMetrics'
import { adminFetch, AdminApiError } from '@/lib/admin/api'
import { parseRMToSen } from '@/lib/money'
import { formatMyPhone } from '@/lib/phone'
import { cn } from '@/lib/utils/cn'
import PickupQr from '@/components/order/PickupQr'
import { normalizeOrder, formatRM, formatCreatedAt, type AdminOrder } from '@/lib/admin/normalizeOrder'
import type { OrderStatus } from '@/types/order'
import { notifyAdminChanged } from './AdminShell'
import { PaymentChip, StatusChip } from './OrderChips'
import { card, dangerButton, darkButton, field, fieldLabel, goButton, lineButton } from './ui'

interface ShortItem {
  productId: string
  name: string
  needed: string
  available: string
}

const STOCK_NOTE: Record<NonNullable<AdminOrder['stockState']>, string> = {
  reserved: 'Stock is held for this order.',
  deducted: 'Stock was taken off when collected.',
  released: 'Held stock was released.',
}

const INV_NOTE: Record<NonNullable<AdminOrder['invState']>, string> = {
  reserved: 'Stock is held for this order (shared with the iPad).',
  collected: 'Stock was taken off when collected.',
  released: 'The stock hold was released.',
}

const MESSAGE_LABEL: Record<string, string> = {
  order_confirmed: 'Order confirmed',
  order_received: 'Order received',
  payment_verified: 'Payment verified',
  order_ready: 'Ready for pickup',
  order_cancelled: 'Order cancelled',
}

const big = 'w-full min-h-[56px]'
const link = 'inline-flex items-center min-h-[44px] text-[15px] underline underline-offset-4 text-ink disabled:opacity-50'

interface StepResult {
  message: { ok: boolean; mode: string } | null
  recount: string[]
}

/** "Butter and Bread flour are out of stock" */
function ranOutReason(names: string[]): string {
  if (!names.length) return ''
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return `${list} ${names.length === 1 ? 'is' : 'are'} out of stock`
}

/** One order: details and the next step. Used full-page (phones), in the
 *  Live Orders split view (iPad / desktop) and in the QR scanner. */
export default function OrderDetail({ docId, embedded = false, onStep }: { docId: string; embedded?: boolean; onStep?: () => void }) {
  const { user } = useAdminSession()
  const [order, setOrder] = useState<AdminOrder | null>(null)
  const [raw, setRaw] = useState<Record<string, unknown>>({})
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [confirmedTotalInput, setConfirmedTotalInput] = useState('')
  const [cancelReason, setCancelReason] = useState('')
  const [ranOut, setRanOut] = useState<string[]>([])
  const [showCancelForm, setShowCancelForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const liveStatus = useRef<OrderStatus | null>(null)
  const [doing, setDoing] = useState<OrderStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [short, setShort] = useState<ShortItem[]>([])
  const [receiptSrc, setReceiptSrc] = useState<string | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)

  useEffect(() => {
    if (!user) return
    setLoadState('loading')
    return liveDoc(
      doc(db, 'orders', docId),
      (snap) => {
        recordReads(1)
        if (!snap.exists()) return setLoadState('missing')
        setRaw({ orderId: snap.id, ...snap.data() })
        const live = normalizeOrder(snap.id, snap.data())
        liveStatus.current = live.status
        setOrder(live)
        setLoadState('ready')
      },
      () => setLoadState('error'),
    )
  }, [docId, user, attempt])

  // The receipt is private: fetched with the admin's token, shown as a blob.
  const receiptKey = order?.receiptPath ?? null
  useEffect(() => {
    if (!receiptKey) return setReceiptSrc(null)
    let url: string | null = null
    let cancelled = false
    ;(async () => {
      try {
        const token = await auth.currentUser?.getIdToken()
        const res = await fetch(`/api/admin/orders/${encodeURIComponent(docId)}/receipt`, { headers: { Authorization: `Bearer ${token}` } })
        if (!res.ok || cancelled) return
        url = URL.createObjectURL(await res.blob())
        setReceiptSrc(url)
      } catch {}
    })()
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [docId, receiptKey])

  if (loadState === 'missing') return <p className="text-sm text-muted">Order {docId} not found.</p>
  if (loadState === 'error') {
    return (
      <div role="alert" className="py-12 text-center space-y-4">
        <p className="text-sm text-ink">Could not load this order.</p>
        <button onClick={() => setAttempt((a) => a + 1)} className={darkButton}>
          Retry
        </button>
      </div>
    )
  }
  if (!order) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="h-8 w-40 bg-sand rounded" />
        <div className="h-24 bg-sand/70 rounded" />
        <div className="h-32 bg-sand/70 rounded" />
      </div>
    )
  }

  // Every status change goes through the server, which moves stock in the
  // same transaction and sends the customer's WhatsApp message after it.
  const updateStatus = async (to: OrderStatus, extra: Record<string, unknown> = {}, done?: string) => {
    const from = order.status
    onStep?.()
    setBusy(true)
    setDoing(to)
    setError(null)
    setNotice(null)
    setShort([])
    try {
      const r = await adminFetch<StepResult>(`/api/admin/orders/${encodeURIComponent(docId)}/transition`, { method: 'POST', body: JSON.stringify({ to, ...extra }) })
      // Saved: show the next step now, even if the live update is still on its way.
      setOrder((cur) => (cur && cur.status === from ? { ...cur, status: to, ...(to === 'paid' && { paymentStatus: 'verified' as const }) } : cur))
      noteMoved(docId, from, to)
      // Not heard back from the live connection: it has gone quiet, get a new one.
      setTimeout(() => liveStatus.current === from && reconnect(), 2500)
      notifyAdminChanged()
      const notes = [done]
      if (r.message?.ok && r.message.mode !== 'mock') notes.push('WhatsApp sent.')
      else if (r.message) notes.push('The WhatsApp message did not go out: send it yourself below.')
      if (r.recount?.length) notes.push(`${r.recount.join(', ')} still shows stock in the shop: correct the count in Stock & Batches.`)
      setNotice(notes.filter(Boolean).join(' '))
      return true
    } catch (e) {
      if (e instanceof AdminApiError) {
        setError(e.message)
        if (Array.isArray(e.data.short)) setShort(e.data.short as ShortItem[])
      } else setError('Could not update the order. Check your connection and try again.')
      return false
    } finally {
      setBusy(false)
      setDoing(null)
    }
  }

  const resend = async (message: string) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await adminFetch('/api/notifications/whatsapp', { method: 'POST', body: JSON.stringify({ orderId: order.docId, message }) })
      setNotice(`“${MESSAGE_LABEL[message]}” sent again on WhatsApp.`)
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'Could not send. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const printTag = async () => {
    const qr = await QRCode.toDataURL(order.orderId, { width: 480, margin: 1 })
    const w = window.open('', '_blank', 'width=420,height=600')
    if (!w) return setError('Allow pop-ups to print the bag tag.')
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    w.document.write(`<!doctype html><title>${esc(order.orderId)}</title><style>body{font-family:system-ui,sans-serif;text-align:center;margin:24px}h1{font-size:40px;margin:8px 0}p{margin:4px 0;font-size:16px}img{width:240px;height:240px}</style>
<img src="${qr}" alt=""><h1>${esc(order.orderId)}</h1><p><b>${esc(order.customerName)}</b></p><p>${esc(order.customerPhone ? formatMyPhone(order.customerPhone) : '')}</p><p>${esc(order.pickupLabel)}</p><p>${order.itemCount} item${order.itemCount === 1 ? '' : 's'}</p>
<script>window.onload=()=>{window.print()}</script>`)
    w.document.close()
  }

  const copyCustomerLink = async () => {
    if (!order.accessToken) return
    const link = `${window.location.origin}/order/${encodeURIComponent(order.orderId)}?t=${encodeURIComponent(order.accessToken)}`
    try {
      await navigator.clipboard.writeText(link)
      setNotice('Customer’s order link copied.')
    } catch {
      setNotice(link)
    }
  }

  // Ticking what ran out writes the reason, unless Sim typed her own.
  const items = [...new Map(order.items.filter((i) => i.productId).map((i) => [i.productId, i.name])).entries()].map(([id, name]) => ({ id, name }))
  const namesOf = (ids: string[]) => items.filter((i) => ids.includes(i.id)).map((i) => i.name)
  const toggleRanOut = (id: string) => {
    const next = ranOut.includes(id) ? ranOut.filter((x) => x !== id) : [...ranOut, id]
    if (!cancelReason.trim() || cancelReason === ranOutReason(namesOf(ranOut))) setCancelReason(ranOutReason(namesOf(next)))
    setRanOut(next)
  }

  const isFinal = order.status === 'collected' || order.status === 'cancelled'
  const pending = order.status === 'new' || order.status === 'confirmed' || order.status === 'awaiting_payment'
  const legacyAccept = order.status === 'new' && order.priceToConfirm && order.confirmedTotal === null
  const total = order.confirmedTotal ?? order.estimatedTotal
  const toConfirm = order.status === 'new' && !legacyAccept
  const lastMessage: OrderMessage | null = order.status === 'cancelled' ? 'order_cancelled' : order.status === 'ready' ? 'order_ready' : pending && order.status !== 'new' ? 'order_confirmed' : null
  // "mock" = automatic sending isn't switched on: nothing really went out.
  const reallySent = !!lastMessage && order.notifications.some((n) => n.key === lastMessage && n.ok && n.mode !== 'mock')

  return (
    <div className="space-y-4 max-w-2xl" data-testid="order-detail">
      {!embedded && (
        <Link href="/admin/orders" className={link}>
          &larr; Live orders
        </Link>
      )}

      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <StatusChip order={order} />
          {!isFinal && <PaymentChip order={order} />}
        </div>
        <h1 className="font-heading text-ink text-3xl md:text-4xl mt-1" data-testid="detail-code">
          {order.orderId}
        </h1>
        {order.createdAt && <p className="text-sm text-muted mt-1">Placed {formatCreatedAt(order.createdAt)}</p>}
      </div>

      {order.problems.length > 0 && (
        <p className="text-sm text-muted border border-line rounded-xl px-4 py-3">
          This order was saved in an older format ({order.problems.join(', ')}). Shown as best as possible.
        </p>
      )}

      <dl className={cn(card, 'p-4 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-[15px]')}>
        <dt className="text-muted">Customer</dt>
        <dd className="text-ink font-medium">{order.customerName}</dd>
        <dt className="text-muted">Phone</dt>
        <dd className="text-ink">
          {order.customerPhone ? (
            <a href={buildAdminWhatsAppLink(order.customerPhone)} target="_blank" rel="noopener noreferrer" className="underline" data-testid="detail-phone">
              {formatMyPhone(order.customerPhone)}
            </a>
          ) : (
            '—'
          )}
        </dd>
        <dt className="text-muted">Pickup</dt>
        <dd className="text-ink font-medium" data-testid="detail-pickup">
          {order.pickupLabel || '—'}
        </dd>
        <dt className="text-muted">Collects</dt>
        <dd className="text-ink">{order.fulfilment === 'courier_pickup' ? `Courier${order.courierNote ? ` · ${order.courierNote}` : ''}` : order.fulfilment === 'delivery' ? 'Delivery' : 'Customer'}</dd>
        {order.notes && (
          <>
            <dt className="text-muted">Notes</dt>
            <dd className="text-ink italic">&quot;{order.notes}&quot;</dd>
          </>
        )}
      </dl>

      <div className={cn(card, 'px-4 divide-y divide-line')}>
        {order.items.length === 0 && <p className="py-3 text-sm text-muted">No items recorded.</p>}
        {order.items.map((item, i) => (
          <div key={`${item.productId}-${i}`} className="flex justify-between gap-4 py-3 text-[15px]">
            <span className="text-ink">
              <strong>{item.qty} ×</strong> {item.name}
              {item.sizeLabel && <span className="text-muted"> · {item.sizeLabel}</span>}
            </span>
            <span className="text-muted whitespace-nowrap">{item.unitPrice !== null ? formatRM(item.unitPrice * item.qty) : 'Ask for price (old order)'}</span>
          </div>
        ))}
        {order.promo?.discounts.map((d, i) => (
          <div key={i} className="flex justify-between gap-4 py-3 text-[15px] text-[#1F5E3B]" data-testid="order-promo">
            <span>Sale: {d.name}</span>
            <span>−{formatRM(d.discountSen / 100)}</span>
          </div>
        ))}
        <div className="flex justify-between py-3 text-base font-semibold">
          <span className="text-ink">{order.itemCount} items · Total</span>
          <span className="text-ink" data-testid="detail-total">
            {formatRM(total)}
            {legacyAccept && ' + price to confirm'}
          </span>
        </div>
      </div>

      {order.invState && (
        <p className="text-sm text-muted" data-testid="inv-state">
          {INV_NOTE[order.invState]}
        </p>
      )}
      {order.stockState && (
        <p className="text-sm text-muted" data-testid="stock-state">
          {STOCK_NOTE[order.stockState]}
        </p>
      )}

      {(error || notice) && (
        <div role={error ? 'alert' : 'status'} className={cn('text-[15px] rounded-xl px-4 py-3', error ? 'text-[#B42318] bg-[#FEF3F2]' : 'text-[#1F5E3B] bg-[#E7F3EC]')}>
          <p>{error ?? notice}</p>
          {short.length > 0 && (
            <ul data-testid="short-list" className="list-disc pl-5 mt-1">
              {short.map((s) => (
                <li key={s.productId}>
                  {s.name}: need {s.needed}, only {s.available} available
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ---- the next step ---- */}
      {legacyAccept && (
        <div className={cn(card, 'p-4 space-y-3')}>
          <p className="text-[15px] text-ink">Older order with &quot;Ask for price&quot; items: enter the full final total, then Accept. The customer then pays on their order page.</p>
          <label className={fieldLabel}>
            Final total (RM)
            <input type="text" inputMode="decimal" value={confirmedTotalInput} onChange={(e) => setConfirmedTotalInput(e.target.value)} className={cn(field, 'mt-1.5')} />
          </label>
          <button
            onClick={() => {
              const sen = parseRMToSen(confirmedTotalInput)
              if (sen === null) return setError('Enter a valid total')
              updateStatus('confirmed', { confirmedTotalSen: sen }, 'Accepted. The customer can now pay.')
            }}
            disabled={busy}
            className={cn(goButton, big)}
          >
            {doing === 'confirmed' ? 'Accepting…' : 'Accept'}
          </button>
        </div>
      )}

      {toConfirm && (
        <section className="space-y-2" aria-label="Confirm">
          <button onClick={() => updateStatus('confirmed', {}, 'Confirmed. The customer can now pay.')} disabled={busy} className={cn(goButton, big)} data-testid="confirm-order">
            {doing === 'confirmed' ? 'Confirming…' : 'Confirm order'}
          </button>
          <p className="text-sm text-muted">Check the items are on the shelf first. The customer is then asked to pay {formatRM(total)}. If something is missing, cancel below with the reason.</p>
        </section>
      )}

      {pending && !legacyAccept && (!toConfirm || order.receiptPath) && (
        <section className="space-y-3" aria-label="Payment">
          {order.receiptPath ? (
            <div className={cn(card, 'p-4 space-y-3')} data-testid="receipt-panel">
              <h2 className="text-base font-semibold text-ink">
                Payment receipt {order.receiptUploadedAt && <span className="text-sm font-normal text-muted">{formatCreatedAt(order.receiptUploadedAt)}</span>}
              </h2>
              {receiptSrc ? (
                <button type="button" onClick={() => setReceiptOpen(true)} className="block w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private blob */}
                  <img src={receiptSrc} alt="Customer's payment receipt" className="max-h-72 mx-auto border border-line rounded-lg" data-testid="receipt-img" />
                  <span className="text-sm underline underline-offset-4 text-ink">Tap to enlarge</span>
                </button>
              ) : (
                <div className="h-40 bg-sand rounded-xl animate-pulse" />
              )}
              {order.receiptUploads > 1 && (
                <p className="text-sm text-[#93370D] bg-[#FFF6E5] rounded-xl px-4 py-3" data-testid="receipt-again">
                  The customer sent {order.receiptUploads} receipts. Only the last is shown. Check they didn&apos;t pay twice.
                </p>
              )}
              <p className="text-sm text-ink">
                Check that <strong>{formatRM(total)}</strong> reached the shop&apos;s account, then verify.
              </p>
            </div>
          ) : (
            <p className="text-[15px] text-muted">No receipt uploaded yet. Verify only if you have seen the payment (e.g. paid at the counter).</p>
          )}
          <button
            onClick={() => updateStatus('paid', {}, 'Payment verified. Now pack the order.')}
            disabled={busy}
            className={cn(order.receiptPath ? goButton : lineButton, big)}
            data-testid="verify-payment"
          >
            {doing === 'paid' ? 'Verifying…' : 'Verify payment'}
          </button>
        </section>
      )}

      {order.status === 'paid' && (
        <button onClick={() => updateStatus('ready', {}, 'Marked ready. The pickup QR is on the customer’s order page.')} disabled={busy} className={cn(goButton, big)} data-testid="mark-ready">
          {doing === 'ready' ? 'Telling the customer…' : <>Mark ready &amp; notify</>}
        </button>
      )}

      {order.status === 'ready' && (
        <div className="space-y-4">
          <button onClick={() => updateStatus('collected', {}, 'Collected. Thank you!')} disabled={busy} className={cn(goButton, big)} data-testid="mark-collected">
            {doing === 'collected' ? 'Saving…' : 'Mark collected'}
          </button>
          <div className={cn(card, 'flex items-center gap-4 p-4')}>
            <PickupQr orderId={order.orderId} size={96} />
            <div className="text-sm space-y-2">
              <p className="text-ink">Bag tag: scan it to open this order.</p>
              <button onClick={printTag} className={lineButton} data-testid="print-tag">
                Print bag tag
              </button>
            </div>
          </div>
        </div>
      )}

      {isFinal && <p className="text-sm text-muted">{order.status === 'collected' ? 'Collected.' : `Cancelled: ${order.cancelReason || 'no reason given'}`}</p>}
      {!order.status && <p className="text-xs text-muted">This order&apos;s status isn&apos;t one the admin recognises, so no actions are offered for it.</p>}

      {/* ---- WhatsApp messages ---- */}
      <section className={cn(card, 'p-4 space-y-3')} aria-label="WhatsApp messages">
        <h2 className="text-base font-semibold text-ink">WhatsApp messages</h2>
        {order.notifications.length === 0 ? (
          <p className="text-sm text-muted">None sent yet.</p>
        ) : (
          <ul className="text-sm space-y-1" data-testid="notifications">
            {order.notifications.map((n, i) => (
              <li key={i} className={n.ok ? 'text-ink/80' : 'text-[#B42318]'}>
                {n.ok ? (n.mode === 'mock' ? '○' : '✓') : '✕'} {MESSAGE_LABEL[n.key] ?? n.key}
                {n.ok && n.mode === 'mock' && ' (not really sent: sending is off here)'} · {formatCreatedAt(new Date(n.at))}
                {!n.ok && n.error && ` · ${n.error}`}
              </li>
            ))}
          </ul>
        )}
        {lastMessage && order.customerPhone && !reallySent && (
          <a
            href={buildAdminWhatsAppLink(order.customerPhone, manualOrderText(lastMessage, raw, window.location.origin))}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(lineButton, big)}
            data-testid="send-manually"
          >
            Send “{MESSAGE_LABEL[lastMessage]}” myself
          </a>
        )}
        <div className="flex flex-wrap gap-x-6">
          {lastMessage && order.customerPhone && (
            <button onClick={() => resend(lastMessage)} disabled={busy} className={link} data-testid="resend">
              {lastMessage === 'order_confirmed' && reallySent ? 'Remind to pay' : `Resend “${MESSAGE_LABEL[lastMessage]}”`}
            </button>
          )}
          {order.accessToken && (
            <button onClick={copyCustomerLink} className={link}>
              Copy customer&apos;s order link
            </button>
          )}
          {order.customerPhone && (
            <a href={buildAdminWhatsAppLink(order.customerPhone, `Hi ${order.customerName}, about your order ${order.orderId}: `)} target="_blank" rel="noopener noreferrer" className={link}>
              Chat on WhatsApp
            </a>
          )}
        </div>
      </section>

      {order.status && !isFinal && !showCancelForm && (
        <button onClick={() => setShowCancelForm(true)} className={cn(link, 'text-[#B42318]')}>
          Cancel order
        </button>
      )}
      {order.status && !isFinal && showCancelForm && (
        <section className={cn(card, 'p-4 space-y-4')} aria-label="Cancel" data-testid="cancel-form">
          {items.length > 0 && (
            <fieldset>
              <legend className={fieldLabel}>Did something run out? Tick it and the shop stops selling it.</legend>
              {items.map((i) => (
                <label key={i.id} className="flex items-center gap-3 min-h-[44px] text-[15px] text-ink">
                  <input type="checkbox" className="w-5 h-5 accent-[#B42318]" checked={ranOut.includes(i.id)} onChange={() => toggleRanOut(i.id)} />
                  {i.name}
                </label>
              ))}
            </fieldset>
          )}
          <label className={fieldLabel}>
            Reason (the customer sees this)
            <input type="text" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Butter is out of stock today" className={cn(field, 'mt-1.5')} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setShowCancelForm(false)} className={lineButton}>
              Keep order
            </button>
            <button
              onClick={async () => {
                if (!cancelReason.trim()) return setError('Enter a reason')
                if (await updateStatus('cancelled', { cancelReason: cancelReason.trim(), ranOut }, 'Cancelled. The reason and a reorder button are on the customer’s order page.')) setShowCancelForm(false)
              }}
              disabled={busy}
              className={dangerButton}
            >
              {doing === 'cancelled' ? 'Cancelling…' : <>Cancel &amp; notify</>}
            </button>
          </div>
        </section>
      )}

      {receiptOpen && receiptSrc && (
        <div className="fixed inset-0 z-[90] bg-ink/90 flex items-center justify-center p-4" onClick={() => setReceiptOpen(false)} role="dialog" aria-label="Receipt">
          {/* eslint-disable-next-line @next/next/no-img-element -- private blob */}
          <img src={receiptSrc} alt="Customer's payment receipt" className="max-w-full max-h-full" />
        </div>
      )}
    </div>
  )
}
