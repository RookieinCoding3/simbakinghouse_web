'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCart } from '@/lib/cart/CartContext'
import ChilledNotice from '@/components/storefront/ChilledNotice'
import { CartPromoLines, useCartPricing } from '@/components/storefront/Promotions'
import { cartLineKey } from '@/types/cart'
import { useAuth } from '@/lib/auth/AuthContext'
import { normalizeMyPhone, phoneProblem, formatMyPhone } from '@/lib/phone'
import { fetchShopSettings, DEFAULT_SETTINGS } from '@/lib/firebase/settings'
import { availableDays, dayLabel, klNow, type PickupDay } from '@/lib/pickup'
import { getAppCheckToken } from '@/lib/firebase/appCheck'
import { saveOrderToken, orderPath } from '@/lib/orderLinks'
import { takeReorderNotice, type ReorderNotice } from '@/lib/cart/reorder'
import { NO_REFUNDS_TEXT } from '@/lib/site'
import { cn } from '@/lib/utils/cn'
import type { Fulfilment } from '@/types/order'

const label = 'block text-xs uppercase tracking-widest text-ink/70 mb-2'
const input = 'w-full bg-white border py-3 px-4 text-ink text-base focus:outline-none'

type Verify = { state: 'idle' } | { state: 'sending' } | { state: 'sent'; resendAt: number; devCode?: string } | { state: 'checking' } | { state: 'verified' }

export default function CheckoutPage() {
  const { items, subtotal, clear } = useCart()
  const pricing = useCartPricing()
  const { user } = useAuth()
  const router = useRouter()

  // Slots come from the live settings; the server's clock (from the form
  // token) corrects a phone whose clock is off.
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [skewMs, setSkewMs] = useState(0)
  useEffect(() => {
    fetchShopSettings().then((s) => {
      setSettings(s)
      setSettingsLoaded(true)
    })
  }, [])

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const normalizedPhone = normalizeMyPhone(phone)
  const phoneError = phoneProblem(phone)
  const [fulfilment, setFulfilment] = useState<Fulfilment>('pickup')
  const [courierNote, setCourierNote] = useState('')
  const [orderTypes, setOrderTypes] = useState({ pickup: true, courierPickup: true })
  const [date, setDate] = useState<string | null>(null)
  const [slot, setSlot] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [reorder, setReorder] = useState<ReorderNotice | null>(null)
  const [honeypot, setHoneypot] = useState('')
  const [formToken, setFormToken] = useState<{ issuedAt: number; token: string } | null>(null)

  useEffect(() => {
    setReorder(takeReorderNotice())
    fetch('/api/order-options')
      .then((r) => (r.ok ? r.json() : null))
      .then((t) => {
        if (!t) return
        setOrderTypes(t)
        if (!t.pickup && t.courierPickup) setFulfilment('courier_pickup')
      })
      .catch(() => {})
    fetch('/api/checkout/token')
      .then((r) => r.json())
      .then((t: { issuedAt: number; token: string }) => {
        setFormToken(t)
        setSkewMs(t.issuedAt - Date.now())
      })
      .catch(() => {})
  }, [])

  // ---- WhatsApp verification ----
  const [verifyRequired, setVerifyRequired] = useState(false)
  const [verify, setVerify] = useState<Verify>({ state: 'idle' })
  const [code, setCode] = useState('')
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  // A changed number starts verification over; an already-verified one
  // (30-day cookie on this device) skips it.
  useEffect(() => {
    setVerify({ state: 'idle' })
    setCode('')
    setVerifyError(null)
    const q = normalizedPhone ? `?phone=${normalizedPhone}` : ''
    let cancelled = false
    fetch(`/api/verify/status${q}`)
      .then((r) => r.json())
      .then((s: { required: boolean; verified: boolean }) => {
        if (cancelled) return
        setVerifyRequired(s.required)
        if (s.verified) setVerify({ state: 'verified' })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [normalizedPhone])

  const sendCode = async () => {
    if (!normalizedPhone) return
    setVerifyError(null)
    setVerify({ state: 'sending' })
    try {
      const res = await fetch('/api/verify/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: normalizedPhone }) })
      const json = await res.json()
      if (!res.ok) {
        setVerifyError(json.error || 'Could not send the code.')
        setVerify(json.retryAfterMs ? { state: 'sent', resendAt: Date.now() + json.retryAfterMs } : { state: 'idle' })
        return
      }
      setVerify({ state: 'sent', resendAt: Date.now() + (json.resendInMs ?? 60_000), devCode: json.devCode })
    } catch {
      setVerifyError('Could not send the code. Check your connection.')
      setVerify({ state: 'idle' })
    }
  }

  const checkCode = useCallback(
    async (value: string) => {
      if (!normalizedPhone || value.length !== 6) return
      setVerifyError(null)
      const prev = verify
      setVerify({ state: 'checking' })
      try {
        const res = await fetch('/api/verify/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: normalizedPhone, code: value }) })
        const json = await res.json()
        if (!res.ok) {
          setVerifyError(json.error || 'That code isn’t right.')
          setVerify(prev.state === 'sent' ? prev : { state: 'sent', resendAt: Date.now() })
          return
        }
        setVerify({ state: 'verified' })
      } catch {
        setVerifyError('Could not check the code. Check your connection.')
        setVerify(prev)
      }
    },
    [normalizedPhone, verify],
  )

  // ---- pickup slots ----
  const days: PickupDay[] = useMemo(() => availableDays(settings.pickup, now + skewMs), [settings.pickup, now, skewMs])
  const today = klNow(now + skewMs).date
  // Keep a valid choice: first open day by default; drop a slot that has
  // just gone past the buffer.
  useEffect(() => {
    if (!days.length) return
    const day = days.find((d) => d.date === date)
    if (!day) {
      setDate(days[0].date)
      setSlot(null)
    } else if (slot && !day.slots.some((s) => s.start === slot)) {
      setSlot(null)
    }
  }, [days, date, slot])
  const dayOptions = days.find((d) => d.date === date)?.slots ?? []
  const chosenSlot = dayOptions.find((s) => s.start === slot) ?? null

  const total = pricing.totalDiscountSen > 0 ? pricing.totalSen / 100 : subtotal
  const verified = !verifyRequired || verify.state === 'verified'
  const missing = [
    !name.trim() && 'your name',
    !normalizedPhone && 'a valid WhatsApp number',
    normalizedPhone && !verified && 'WhatsApp verification',
    !chosenSlot && 'a pickup time',
    !consent && 'agreement to the terms',
  ].filter(Boolean) as string[]
  const canSubmit = missing.length === 0 && !submitting && !!formToken

  const codeRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (verify.state === 'sent') codeRef.current?.focus()
  }, [verify.state])

  if (items.length === 0) {
    return (
      <main className="min-h-[70vh] bg-paper flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <h1 className="font-heading text-ink text-4xl mb-4">Your cart is empty</h1>
          {reorder && reorder.unavailable.length > 0 && <ReorderBanner notice={reorder} />}
          <p className="text-ink/70 text-sm mb-8">Add something from the shop before checking out.</p>
          <Link href="/products" className="inline-flex items-center px-8 min-h-[52px] bg-ink hover:bg-clay text-paper font-medium uppercase tracking-widest text-xs">
            Browse products
          </Link>
        </div>
      </main>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!canSubmit || !normalizedPhone || !chosenSlot) {
      setPhoneTouched(true)
      if (missing.length) setError(`Still needed: ${missing.join(', ')}.`)
      return
    }
    setSubmitting(true)
    try {
      const appCheckToken = await getAppCheckToken()
      const idToken = user ? await user.getIdToken() : null
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(appCheckToken && { 'X-Firebase-AppCheck': appCheckToken }),
          ...(idToken && { Authorization: `Bearer ${idToken}` }),
        },
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: normalizedPhone,
          fulfilment,
          ...(fulfilment === 'courier_pickup' && { courierNote: courierNote.trim() }),
          collectDate: chosenSlot.date,
          collectTime: chosenSlot.start,
          notes,
          items: items.map((item) => ({
            productId: item.productId,
            ...(item.sellUnitId && { sellUnitId: item.sellUnitId }),
            name: item.name,
            qty: item.qty,
          })),
          company: honeypot,
          formIssuedAt: formToken?.issuedAt ?? null,
          formToken: formToken?.token ?? null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        if (json.needsVerification) setVerify({ state: 'idle' })
        setError(json.error || 'Something went wrong, please try again')
        setSubmitting(false)
        return
      }
      const { orderId, accessToken } = json as { orderId: string; accessToken: string }
      saveOrderToken(orderId, accessToken)
      clear()
      router.push(orderPath(orderId, accessToken, 'new=1'))
    } catch {
      setError('Something went wrong, please try again')
      setSubmitting(false)
    }
  }

  // Live: red as soon as what's typed isn't (yet) a valid mobile number.
  const showPhoneError = phoneTouched || phone.trim() !== ''

  return (
    <main className="min-h-screen bg-paper px-4 pt-6 pb-16 md:py-16">
      <div className="max-w-xl mx-auto">
        <h1 className="font-heading text-ink text-4xl mb-6">Checkout</h1>

        {reorder && <ReorderBanner notice={reorder} />}

        {/* Summary */}
        <details className="mb-8 border border-line bg-white group" open>
          <summary className="flex justify-between items-center px-4 py-3 cursor-pointer list-none text-sm">
            <span className="font-medium text-ink">
              {items.reduce((n, i) => n + i.qty, 0)} items <span className="text-muted group-open:hidden">· show</span>
            </span>
            <span className="font-semibold text-ink" data-testid="checkout-total">
              RM {total.toFixed(2)}
            </span>
          </summary>
          <div className="border-t border-line divide-y divide-line px-4">
            {items.map((item) => (
              <div key={cartLineKey(item)} className="flex justify-between gap-3 py-3 text-sm">
                <span className="text-ink">
                  {item.qty} × {item.name}
                  {item.sellUnitLabel && <span className="text-muted"> · {item.sellUnitLabel}</span>}
                  {item.chilled && <span className="text-[#1F4A63]"> · ❄ Chilled</span>}
                </span>
                <span className="text-muted whitespace-nowrap">RM {(item.unitPrice * item.qty).toFixed(2)}</span>
              </div>
            ))}
            {(pricing.totalDiscountSen > 0 || pricing.mixMatchPrompts.length > 0 || pricing.thresholdPrompt) && (
              <div className="py-3">
                <div className="flex justify-between text-sm text-muted pb-2">
                  <span>Subtotal</span>
                  <span>RM {subtotal.toFixed(2)}</span>
                </div>
                <CartPromoLines />
              </div>
            )}
            <div className="flex justify-between py-3 text-sm font-semibold">
              <span className="text-ink">Total to pay</span>
              <span className="text-ink">RM {total.toFixed(2)}</span>
            </div>
          </div>
        </details>
        {items.some((i) => i.chilled) && <ChilledNotice className="-mt-4 mb-8" title="Chilled items in your cart" />}

        <form onSubmit={handleSubmit} className="space-y-8" noValidate>
          <div aria-hidden="true" className="absolute left-[-9999px] w-px h-px overflow-hidden">
            <label htmlFor="company">Company</label>
            <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </div>

          <section className="space-y-5" aria-labelledby="details-title">
            <h2 id="details-title" className="text-sm font-semibold text-ink">1. Your details</h2>
            <div>
              <label htmlFor="name" className={label}>Name</label>
              <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={cn(input, 'border-line focus:border-ink/40')} />
            </div>

            <div>
              <label htmlFor="phone" className={label}>WhatsApp number</label>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() => setPhoneTouched(true)}
                placeholder="012-345 6789"
                aria-invalid={showPhoneError && !!phoneError ? true : undefined}
                aria-describedby="phone-hint"
                data-testid="phone-input"
                className={cn(
                  input,
                  showPhoneError && phoneError ? 'border-[#B42318] border-2 focus:border-[#B42318] bg-[#FEF3F2]' : normalizedPhone ? 'border-[#1F7A4D] focus:border-[#1F7A4D]' : 'border-line focus:border-ink/40',
                )}
              />
              <p id="phone-hint" className={cn('text-xs mt-1.5', showPhoneError && phoneError ? 'text-[#B42318] font-medium' : 'text-muted')} data-testid="phone-hint" role={showPhoneError && phoneError ? 'alert' : undefined}>
                {showPhoneError && phoneError
                  ? phoneError
                  : normalizedPhone
                    ? `Order updates go to ${formatMyPhone(normalizedPhone)} on WhatsApp.`
                    : 'We send your order updates here on WhatsApp.'}
              </p>

              {normalizedPhone && verifyRequired && (
                <div className="mt-3" data-testid="verify-box">
                  {verify.state === 'verified' ? (
                    <p className="flex items-center gap-2 text-sm text-[#1F7A4D] font-semibold" data-testid="verified">
                      <span aria-hidden="true">✓</span> WhatsApp number verified
                    </p>
                  ) : verify.state === 'idle' || verify.state === 'sending' ? (
                    <div className="border border-line bg-white p-4 space-y-3">
                      <p className="text-sm text-ink/80">To make sure we can reach you, we&apos;ll send a 6-digit code to this number on WhatsApp.</p>
                      <button
                        type="button"
                        onClick={sendCode}
                        disabled={verify.state === 'sending'}
                        className="w-full min-h-[48px] bg-[#1F7A4D] hover:bg-[#186640] disabled:opacity-60 text-white text-sm font-semibold"
                        data-testid="send-code"
                      >
                        {verify.state === 'sending' ? 'Sending…' : 'Verify via WhatsApp'}
                      </button>
                    </div>
                  ) : (
                    <div className="border border-line bg-white p-4 space-y-3">
                      <label htmlFor="otp" className="block text-sm text-ink/80">
                        Enter the 6-digit code we sent to {formatMyPhone(normalizedPhone)} on WhatsApp.
                      </label>
                      <input
                        id="otp"
                        ref={codeRef}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={code}
                        disabled={verify.state === 'checking'}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, '').slice(0, 6)
                          setCode(v)
                          if (v.length === 6) checkCode(v)
                        }}
                        className={cn(input, 'border-line focus:border-ink/40 tracking-[0.5em] text-center text-xl font-semibold')}
                        data-testid="otp-input"
                      />
                      {verify.state === 'sent' && verify.devCode && (
                        <p className="text-xs text-muted" data-testid="dev-code">
                          Test mode (no WhatsApp sent): your code is <strong>{verify.devCode}</strong>
                        </p>
                      )}
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-muted">{verify.state === 'checking' ? 'Checking…' : 'Didn’t get it?'}</span>
                        {verify.state === 'sent' && verify.resendAt > now ? (
                          <span className="text-muted">Resend in {Math.ceil((verify.resendAt - now) / 1000)}s</span>
                        ) : (
                          <button type="button" onClick={sendCode} className="underline text-ink">
                            Send a new code
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {verifyError && (
                    <p className="text-xs text-[#B42318] mt-2" role="alert">
                      {verifyError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="space-y-4" aria-labelledby="pickup-title">
            <h2 id="pickup-title" className="text-sm font-semibold text-ink">2. Pickup</h2>
            {orderTypes.pickup && orderTypes.courierPickup && (
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How you collect">
                {(
                  [
                    ['pickup', 'I’ll collect'],
                    ['courier_pickup', 'My courier collects'],
                  ] as const
                ).map(([value, text]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={fulfilment === value}
                    onClick={() => setFulfilment(value)}
                    className={cn('min-h-[48px] border text-sm px-2', fulfilment === value ? 'border-ink bg-ink text-paper' : 'border-line bg-white text-ink')}
                  >
                    {text}
                  </button>
                ))}
              </div>
            )}
            {fulfilment === 'courier_pickup' && (
              <textarea
                aria-label="Courier details"
                value={courierNote}
                onChange={(e) => setCourierNote(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="Courier details (e.g. Grab, driver comes at 11 AM). You book it; we don’t deliver."
                className={cn(input, 'border-line focus:border-ink/40')}
              />
            )}

            {!settingsLoaded ? (
              <div className="h-24 bg-sand/60 animate-pulse" aria-busy="true" />
            ) : days.length === 0 ? (
              <p className="text-sm text-[#B42318]">No pickup times are open right now. Please check back later or message us on WhatsApp.</p>
            ) : (
              <>
                <div>
                  <span className={label}>Day</span>
                  <div className="-mx-4 px-4 overflow-x-auto no-scrollbar">
                    <div className="flex gap-2 w-max" role="radiogroup" aria-label="Pickup day">
                      {days.map((d) => (
                        <button
                          key={d.date}
                          type="button"
                          role="radio"
                          aria-checked={date === d.date}
                          onClick={() => {
                            setDate(d.date)
                            setSlot(null)
                          }}
                          className={cn('px-4 min-h-[44px] border text-sm whitespace-nowrap', date === d.date ? 'border-ink bg-ink text-paper' : 'border-line bg-white text-ink')}
                          data-testid="pickup-day"
                        >
                          {dayLabel(d.date, today)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <span className={label}>Time</span>
                  {(['morning', 'afternoon'] as const).map((session) => {
                    const list = dayOptions.filter((s) => s.session === session)
                    if (!list.length) return null
                    return (
                      <div key={session} className="mb-3">
                        {dayOptions.some((s) => s.session === 'afternoon') && <p className="text-xs text-muted mb-1.5 capitalize">{session}</p>}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label={`${session} pickup times`}>
                          {list.map((s) => (
                            <button
                              key={s.start}
                              type="button"
                              role="radio"
                              aria-checked={slot === s.start}
                              onClick={() => setSlot(s.start)}
                              className={cn('min-h-[44px] border text-sm', slot === s.start ? 'border-ink bg-ink text-paper' : 'border-line bg-white text-ink hover:border-ink')}
                              data-testid="pickup-slot"
                              data-start={s.start}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </section>

          <section aria-labelledby="notes-title">
            <label id="notes-title" htmlFor="notes" className={label}>
              Notes (optional)
            </label>
            <textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} className={cn(input, 'border-line focus:border-ink/40')} />
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-ink">3. Pay</h2>
            <p className="text-sm text-ink/80">
              Don&apos;t pay yet. We check your items first. Once we confirm, your order page shows our <strong>DuitNow QR</strong>: pay in your banking app, then upload the receipt there.
            </p>
            <p className="text-sm font-semibold text-ink border border-ink/20 bg-sand/60 px-3 py-2" data-testid="checkout-no-refunds">
              {NO_REFUNDS_TEXT}
            </p>
            <label className="flex items-start gap-3 text-sm text-ink/80">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 w-5 h-5" data-testid="consent" />
              <span>
                I agree to the{' '}
                <Link href="/terms" prefetch={false} target="_blank" className="underline hover:text-ink">
                  Terms of Sale
                </Link>{' '}
                and the{' '}
                <Link href="/privacy" prefetch={false} target="_blank" className="underline hover:text-ink">
                  Privacy Notice
                </Link>
                .
              </span>
            </label>
          </section>

          {error && (
            <p className="text-sm text-[#B42318]" role="alert" data-testid="checkout-error">
              {error}
            </p>
          )}

          <div className="sticky bottom-0 -mx-4 px-4 py-3 bg-paper/95 backdrop-blur border-t border-line" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <button
              type="submit"
              disabled={!canSubmit}
              aria-disabled={!canSubmit}
              className="w-full bg-ink hover:bg-clay disabled:bg-ink/30 disabled:cursor-not-allowed text-paper min-h-[56px] font-semibold text-sm uppercase tracking-[0.14em] transition-colors"
              data-testid="place-order"
            >
              {submitting ? 'Placing order…' : `Place order · RM ${total.toFixed(2)}`}
            </button>
            {!canSubmit && !submitting && missing.length > 0 && <p className="text-xs text-muted text-center mt-2">Still needed: {missing.join(', ')}</p>}
          </div>
        </form>
      </div>
    </main>
  )
}

function ReorderBanner({ notice }: { notice: ReorderNotice }) {
  return (
    <div className="mb-6 border border-[#FEC84B] bg-[#FFFAEB] p-4 text-sm text-[#7A2E0E] text-left" role="status" data-testid="reorder-notice">
      <p className="font-semibold">
        {notice.added > 0 ? `${notice.added} item${notice.added === 1 ? '' : 's'} from order ${notice.orderId} added to your cart.` : `Nothing from order ${notice.orderId} could be added.`}
      </p>
      {notice.unavailable.length > 0 && (
        <ul className="mt-2 list-disc pl-5 space-y-0.5">
          {notice.unavailable.map((u) => (
            <li key={u.name}>
              {u.name}: <strong>{u.reason}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
