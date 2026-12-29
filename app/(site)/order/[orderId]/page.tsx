'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import type { PublicOrderView } from '@/types/order'
import { useStorefrontSettings } from '@/components/storefront/StorefrontSettings'
import { askOrder, waLink } from '@/lib/storefront/ask'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import PickupQr from '@/components/order/PickupQr'
import { useCart } from '@/lib/cart/CartContext'
import { planReorder, saveReorderNotice } from '@/lib/cart/reorder'
import { compressImage } from '@/lib/imageCompress'
import { saveOrderToken, savedOrderToken } from '@/lib/orderLinks'
import { NO_REFUNDS_TEXT, SHOP_MAPS_URL } from '@/lib/site'
import { cn } from '@/lib/utils/cn'

const POLL_MS = 15_000

export default function OrderStatusPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const search = useSearchParams()
  const [token, setToken] = useState<string | null>(null)
  const [last4, setLast4] = useState<string | null>(null)
  const [order, setOrder] = useState<PublicOrderView | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'need-link' | 'error'>('loading')
  const [last4Input, setLast4Input] = useState('')
  const [last4Error, setLast4Error] = useState<string | null>(null)

  // The link's ?t= wins; else the token this browser saved at checkout.
  useEffect(() => {
    const t = search.get('t') || savedOrderToken(orderId)
    if (t) setToken(t)
    else setState('need-link')
  }, [orderId, search])

  const load = useCallback(
    async (quiet = false) => {
      if (!token && !last4) return
      const q = token ? `t=${encodeURIComponent(token)}` : `last4=${last4}`
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}?${q}`, { cache: 'no-store' })
        if (res.status === 404) {
          if (!quiet) {
            setState('need-link')
            if (last4) setLast4Error('Order not found. Check the last 4 digits.')
          }
          return
        }
        if (!res.ok) throw new Error()
        setOrder(await res.json())
        setState('ready')
        // Only a link that worked is kept: a mistyped one never replaces it.
        if (token) saveOrderToken(orderId, token)
      } catch {
        if (!quiet) setState('error')
      }
    },
    [orderId, token, last4],
  )

  useEffect(() => {
    load()
  }, [load])

  // Live status: refresh every 15 s while the page is open and the order
  // is still moving, and straight away when the customer comes back to it.
  const final = order?.status === 'collected' || order?.status === 'cancelled'
  useEffect(() => {
    if (!order || final) return
    const tick = () => document.visibilityState === 'visible' && load(true)
    const t = setInterval(tick, POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [order, final, load])

  return (
    <main className="min-h-screen bg-paper px-4 pt-6 pb-16 md:py-16">
      <div className="max-w-lg mx-auto">
        <p className="text-xs uppercase tracking-widest text-ink/50">Order</p>
        <h1 className="font-heading text-ink text-4xl md:text-5xl mb-6" data-testid="order-code">
          {orderId}
        </h1>

        {state === 'loading' && <div className="h-40 bg-sand/60 animate-pulse" aria-busy="true" />}
        {state === 'error' && (
          <div role="alert" className="space-y-3">
            <p className="text-sm text-ink">Couldn&apos;t load this order. Check your connection.</p>
            <button onClick={() => load()} className="bg-ink text-paper px-6 min-h-[44px] text-xs uppercase tracking-widest">
              Try again
            </button>
          </div>
        )}
        {state === 'need-link' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!/^\d{4}$/.test(last4Input)) return setLast4Error('Enter the last 4 digits of your phone number')
              setLast4Error(null)
              setLast4(last4Input)
            }}
            className="space-y-4"
          >
            <p className="text-sm text-ink/80">Open this order from the link in your WhatsApp messages from Sim Baking House.</p>
            <p className="text-sm text-muted">Older orders: enter the last 4 digits of the phone number used for the order.</p>
            <input
              aria-label="Last 4 digits of your phone number"
              inputMode="numeric"
              maxLength={4}
              value={last4Input}
              onChange={(e) => setLast4Input(e.target.value.replace(/\D/g, ''))}
              className="w-full bg-white border border-line py-3 px-4 text-base"
            />
            {last4Error && <p className="text-xs text-[#B42318]">{last4Error}</p>}
            <button type="submit" className="bg-ink text-paper px-8 min-h-[48px] text-xs uppercase tracking-widest">
              View order
            </button>
          </form>
        )}
        {state === 'ready' && order && <OrderView order={order} token={token} onChanged={() => load(true)} justPlaced={search.get('new') === '1'} reorderParam={search.get('reorder') === 'true'} />}
      </div>
    </main>
  )
}

const STEPS = ['Placed', 'Confirmed', 'Paid', 'Ready', 'Collected'] as const
function stepIndex(o: PublicOrderView): number {
  if (o.status === 'collected') return 4
  if (o.status === 'ready') return 3
  if (o.status === 'paid' || o.paymentStatus === 'verified') return 2
  if (o.status === 'confirmed' || o.status === 'awaiting_payment') return 1
  return 0
}

function OrderView({ order, token, onChanged, justPlaced, reorderParam }: { order: PublicOrderView; token: string | null; onChanged: () => void; justPlaced: boolean; reorderParam: boolean }) {
  const { whatsappNumber } = useStorefrontSettings()
  const name = order.customerName.trim()
  return (
    <div className="space-y-8">
      {order.status === 'cancelled' ? (
        <CancelledBlock order={order} highlight={reorderParam} />
      ) : (
        <>
          <ol className="grid grid-cols-5 gap-1" aria-label="Order progress" data-testid="order-progress">
            {STEPS.map((s, i) => {
              const done = i <= stepIndex(order)
              return (
                <li key={s} className="text-center">
                  <span className={cn('block h-1.5 rounded-full mb-1.5', done ? 'bg-[#1F7A4D]' : 'bg-line')} />
                  <span className={cn('text-[12px] sm:text-[13px]', done ? 'text-ink font-semibold' : 'text-muted')} aria-current={i === stepIndex(order) ? 'step' : undefined}>
                    {s}
                  </span>
                </li>
              )
            })}
          </ol>
          {justPlaced && order.awaitingConfirmation && (
            <p className="text-sm text-ink" data-testid="order-placed">
              Thanks{name ? `, ${name}` : ''}! We have your order.
            </p>
          )}
          <StatusBlock order={order} token={token} onChanged={onChanged} />
        </>
      )}

      <section aria-labelledby="pickup-h" className="border border-line bg-white p-4 space-y-1 text-sm">
        <h2 id="pickup-h" className="text-xs uppercase tracking-widest text-ink/60 mb-1">
          Pickup
        </h2>
        <p className="text-ink font-medium" data-testid="order-pickup">
          {order.pickup.label}
        </p>
        <p className="text-muted">
          {order.fulfilment === 'courier_pickup' ? `Your courier collects${order.courierNote ? `: ${order.courierNote}` : ''}` : 'You collect at the shop'}
        </p>
        <a href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer" className="inline-block underline text-ink pt-1">
          Directions to the shop
        </a>
      </section>

      <section aria-labelledby="items-h">
        <h2 id="items-h" className="text-xs uppercase tracking-widest text-ink/60 mb-2">
          Items
        </h2>
        <div className="border-y border-line divide-y divide-line">
          {order.items.map((item, i) => (
            <div key={`${item.productId}-${i}`} className="flex justify-between gap-3 py-3 text-sm">
              <span className="text-ink">
                {item.qty} × {item.name}
                {item.sellUnitLabel && <span className="text-muted"> · {item.sellUnitLabel}</span>}
              </span>
              <span className="text-muted whitespace-nowrap">{item.unitPriceSnapshot !== null ? `RM ${(item.unitPriceSnapshot * item.qty).toFixed(2)}` : 'Price set by shop'}</span>
            </div>
          ))}
          {order.discounts.map((d) => (
            <div key={d.name} className="flex justify-between py-3 text-sm text-[#1F5E3B]">
              <span>Sale: {d.name}</span>
              <span>−RM {(d.discountSen / 100).toFixed(2)}</span>
            </div>
          ))}
          <div className="flex justify-between py-3 text-sm font-semibold">
            <span>Total</span>
            <span data-testid="order-total">{order.awaitingTotal ? 'Being confirmed' : `RM ${order.total.toFixed(2)}`}</span>
          </div>
        </div>
      </section>

      <div className="space-y-2 text-xs text-muted">
        <p>{NO_REFUNDS_TEXT}</p>
        {token && (
          <Link href="/orders" className="inline-block underline text-ink text-sm py-2" data-testid="to-your-orders">
            Your orders
          </Link>
        )}
        <a
          href={waLink(whatsappNumber, askOrder(order.orderId, order.pickup.label))}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-fit items-center gap-2 text-[#1F7A4D] font-semibold"
        >
          <WhatsAppIcon className="w-4 h-4" /> Ask about this order on WhatsApp
        </a>
      </div>
    </div>
  )
}

function StatusBlock({ order, token, onChanged }: { order: PublicOrderView; token: string | null; onChanged: () => void }) {
  if (order.awaitingTotal) {
    return <Notice tone="amber" title="We're confirming your total">This order has items whose price we set by hand. We&apos;ll update the total here, then you can pay.</Notice>
  }
  if (order.awaitingConfirmation) {
    return (
      <Notice tone="amber" title="Waiting for Sim to confirm">
        Please don&apos;t pay yet. Sim is checking that everything is in stock. This page updates by itself, and the payment QR shows here once your order is confirmed. You can keep shopping: this order stays under Your orders on this phone or computer.
      </Notice>
    )
  }
  if (order.paymentDue && token) return <PayBlock order={order} token={token} onChanged={onChanged} />
  if (order.paymentDue) {
    return <Notice tone="amber" title="Payment pending">Open this order from your WhatsApp link to pay and upload your receipt.</Notice>
  }
  switch (order.status) {
    case 'paid':
      return (
        <Notice tone="green" title="Payment verified">
          We&apos;re preparing your order. We&apos;ll message you on WhatsApp when it&apos;s ready.
        </Notice>
      )
    case 'ready':
      return (
        <section id="pickup-qr" className="border-2 border-[#1F7A4D] bg-[#EEF7F1] p-5 text-center space-y-3 scroll-mt-20" data-testid="ready-block">
          <h2 className="text-lg font-semibold text-ink">Ready for pickup</h2>
          <p className="text-sm text-ink/80">Show this QR code at the counter.</p>
          <PickupQr orderId={order.orderId} pickupCode={order.pickupCode} size={220} className="mx-auto bg-white p-2 border border-line" />
          <p className="font-heading text-3xl text-ink">{order.orderId}</p>
          <p className="text-sm text-ink">{order.pickup.label}</p>
        </section>
      )
    case 'collected':
      return (
        <Notice tone="green" title="Collected">
          Thank you for shopping with Sim Baking House!
        </Notice>
      )
    default:
      return <Notice tone="green" title="Payment verified">We&apos;re preparing your order.</Notice>
  }
}

function PayBlock({ order, token, onChanged }: { order: PublicOrderView; token: string; onChanged: () => void }) {
  const qrSrc = `/api/orders/${encodeURIComponent(order.orderId)}/qr?t=${encodeURIComponent(token)}`
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const hasReceipt = order.paymentStatus === 'receipt_uploaded'

  // Share sheet ("Save Image") on phones that support sharing files, a
  // plain download everywhere else.
  const saveQr = async () => {
    setSaving(true)
    try {
      const blob = await (await fetch(`${qrSrc}&download=1`)).blob()
      const file = new File([blob], `SimBakingHouse-DuitNow-${order.orderId}.png`, { type: blob.type || 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'DuitNow QR' }).catch(() => {})
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = file.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      }
    } finally {
      setSaving(false)
    }
  }

  const upload = async (file: File) => {
    setUploadError(null)
    setUploading(true)
    try {
      const body = new FormData()
      body.set('t', token)
      body.set('file', await compressImage(file), 'receipt.jpg')
      const res = await fetch(`/api/orders/${encodeURIComponent(order.orderId)}/receipt`, { method: 'POST', body })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Upload failed. Try again.')
      onChanged()
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed. Try again.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="border-2 border-ink bg-white p-5 space-y-5" aria-labelledby="pay-h" data-testid="pay-block">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="pay-h" className="text-lg font-semibold text-ink">
          {hasReceipt ? 'Receipt received' : 'Confirmed. Pay by DuitNow QR'}
        </h2>
        <p className="text-2xl font-semibold text-ink whitespace-nowrap" data-testid="pay-total">
          RM {order.total.toFixed(2)}
        </p>
      </div>

      {hasReceipt ? (
        <div className="space-y-3" data-testid="receipt-uploaded">
          <p className="text-sm text-ink/80">Thanks! We&apos;ll check your payment. No need to pay again. We message you on WhatsApp when your order is ready.</p>
          {order.receiptUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- private image from our own route
            <img src={order.receiptUrl} alt="Your payment receipt" className="max-h-64 border border-line mx-auto" />
          )}
        </div>
      ) : order.qrAvailable ? (
        <div className="space-y-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- private image from our own route */}
          <img src={qrSrc} alt="Sim Baking House DuitNow QR code" className="w-64 max-w-full mx-auto border border-line" data-testid="duitnow-qr" />
          <button type="button" onClick={saveQr} disabled={saving} className="w-full min-h-[48px] border border-ink text-ink text-sm font-semibold" data-testid="save-qr">
            {saving ? 'Saving…' : 'Save QR image'}
          </button>
          <ol className="text-left text-sm text-ink/80 list-decimal pl-5 space-y-1">
            <li>Save the QR, or screenshot this page.</li>
            <li>
              In your banking app, open <strong>DuitNow QR</strong> and choose the image from your gallery.
            </li>
            <li>
              Pay exactly <strong>RM {order.total.toFixed(2)}</strong>, then upload the receipt below.
            </li>
          </ol>
        </div>
      ) : (
        <p className="text-sm text-ink/80">Our payment QR isn&apos;t available right now. Please message us on WhatsApp to pay.</p>
      )}

      <div>
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" id="receipt" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} data-testid="receipt-input" />
        <label
          htmlFor="receipt"
          className={cn(
            'flex items-center justify-center gap-2 w-full min-h-[52px] text-sm font-semibold cursor-pointer',
            hasReceipt ? 'border border-line text-ink' : 'bg-ink text-paper hover:bg-clay',
            uploading && 'opacity-60 pointer-events-none',
          )}
        >
          {uploading ? 'Uploading…' : hasReceipt ? 'Replace receipt' : '📷 Upload payment receipt'}
        </label>
        <p className="text-xs text-muted mt-1.5 text-center">Take a photo or choose a screenshot.</p>
        {uploadError && (
          <p className="text-xs text-[#B42318] mt-2 text-center" role="alert">
            {uploadError}
          </p>
        )}
      </div>
    </section>
  )
}

function CancelledBlock({ order, highlight }: { order: PublicOrderView; highlight: boolean }) {
  const { addItem } = useCart()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (highlight) btn.current?.scrollIntoView({ block: 'center' })
  }, [highlight])

  const reorder = async () => {
    setBusy(true)
    const plan = await planReorder(order.items.map((i) => ({ productId: i.productId, sellUnitId: i.sellUnitId, sellUnitLabel: i.sellUnitLabel, name: i.name, qty: i.qty })))
    for (const a of plan.add) addItem(a.product, a.qty, a.unit, { openDrawer: false })
    saveReorderNotice({ orderId: order.orderId, added: plan.add.length, unavailable: plan.unavailable })
    router.push('/checkout')
  }

  return (
    <section className="border border-[#B42318]/40 bg-[#FEF3F2] p-5 space-y-4" data-testid="cancelled-block">
      <div>
        <h2 className="text-lg font-semibold text-ink">Order cancelled</h2>
        <p className="text-sm text-ink/80 mt-1">
          <span className="font-medium">Reason:</span> <span data-testid="cancel-reason">{order.cancelReason || 'Not given'}</span>
        </p>
      </div>
      <button
        ref={btn}
        type="button"
        onClick={reorder}
        disabled={busy}
        className={cn('w-full min-h-[56px] bg-ink hover:bg-clay text-paper text-sm font-semibold uppercase tracking-[0.12em]', highlight && 'ring-4 ring-clay/40')}
        data-testid="reorder"
      >
        {busy ? 'Checking stock…' : 'Reorder these items'}
      </button>
      <p className="text-xs text-muted">We&apos;ll add everything that&apos;s still in stock at today&apos;s price and tell you about anything that isn&apos;t.</p>
      <Link href="/products" className="text-sm underline text-ink">
        Or browse the shop
      </Link>
    </section>
  )
}

function Notice({ tone, title, children }: { tone: 'green' | 'amber'; title: string; children: React.ReactNode }) {
  return (
    <section className={cn('p-5 border', tone === 'green' ? 'border-[#1F7A4D]/40 bg-[#EEF7F1]' : 'border-[#FEC84B] bg-[#FFFAEB]')} data-testid="status-notice">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <p className="text-sm text-ink/80 mt-1">{children}</p>
    </section>
  )
}
