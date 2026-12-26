'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { adminFetch, AdminApiError } from '@/lib/admin/api'
import { orderIdFromScan, pickupCodeFromScan } from '@/lib/admin/scanText'
import { cn } from '@/lib/utils/cn'
import { darkButton, goButton } from './ui'
import OrderDetail from './OrderDetail'
import QrCamera, { type LastRead } from './QrCamera'
import { notifyAdminChanged } from './AdminShell'

type Outcome = { tone: 'busy' | 'done' | 'stop' | 'check'; title: string; text: string }

const TONE: Record<Outcome['tone'], string> = {
  busy: 'bg-sand text-ink',
  done: 'bg-[#1F7A4D] text-white',
  stop: 'bg-[#B42318] text-white',
  check: 'bg-[#FFF6E5] text-[#7A2E0E]',
}

/**
 * Scanner for pickup QR codes. The customer's own pickup QR completes a
 * paid, ready order by itself: big green Done. Anything else (not paid,
 * not ready, already collected, a copied code) is a big red Stop with the
 * reason. A bag tag or typed code only opens the order, with a Mark
 * collected button.
 */
export default function ScanOrder({ onClose }: { onClose: () => void }) {
  const [orderId, setOrderId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [manual, setManual] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const last = useRef<LastRead>({ text: '', at: 0 })

  const open = useCallback(async (id: string, code: string | null) => {
    setError(null)
    setOutcome(code ? { tone: 'busy', title: 'Checking…', text: '' } : null)
    setOrderId(id)
    if (!code) return
    try {
      const r = await adminFetch<{ unchanged?: boolean }>(`/api/admin/orders/${encodeURIComponent(id)}/transition`, { method: 'POST', body: JSON.stringify({ to: 'collected', pickupCode: code }) })
      if (r.unchanged) setOutcome({ tone: 'stop', title: 'Stop: already collected', text: 'This order was handed over before. Do not give it out again.' })
      else {
        setOutcome({ tone: 'done', title: 'Done', text: 'Hand over the order.' })
        notifyAdminChanged()
      }
      navigator.vibrate?.(r.unchanged ? [120, 80, 120] : 80)
    } catch (e) {
      if (e instanceof AdminApiError) {
        setOutcome({ tone: 'stop', title: "Stop: don't hand over yet", text: e.message })
        navigator.vibrate?.([120, 80, 120])
      } else setOutcome({ tone: 'check', title: 'No connection', text: 'Check the order below, then mark it collected by hand.' })
    }
  }, [])

  const onRead = useCallback(
    (text: string) => {
      const id = orderIdFromScan(text)
      if (id) open(id, pickupCodeFromScan(text))
      else setError("That's not one of our order QR codes. Ask the customer to open their order page.")
    },
    [open],
  )

  const next = () => {
    last.current = { ...last.current, at: Date.now() } // still in view: don't read it again
    setOrderId(null)
    setOutcome(null)
    setManual('')
    setError(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[80] bg-ink/60 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label="Scan order QR">
      <div className="bg-paper w-full md:max-w-2xl max-h-[95dvh] overflow-y-auto rounded-t-2xl md:rounded-2xl p-4 md:p-6" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }} data-testid="scan-modal">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-ink">{orderId ? orderId : 'Scan order QR'}</h2>
          <button onClick={onClose} className="w-11 h-11 rounded-full border border-line text-ink" aria-label="Close scanner">
            ✕
          </button>
        </div>
        {orderId ? (
          <>
            {outcome && (
              <div role={outcome.tone === 'done' || outcome.tone === 'busy' ? 'status' : 'alert'} className={cn('mb-4 rounded-2xl px-5 py-7 text-center', TONE[outcome.tone])} data-testid="scan-outcome" data-tone={outcome.tone}>
                {outcome.tone === 'done' && (
                  <svg className="mx-auto mb-2 h-14 w-14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
                <p className="text-[28px] leading-tight font-semibold">{outcome.title}</p>
                {outcome.text && <p className="mt-2 text-[17px]">{outcome.text}</p>}
              </div>
            )}
            <button onClick={next} disabled={outcome?.tone === 'busy'} className={cn(outcome?.tone === 'done' ? goButton : darkButton, 'mb-6 w-full min-h-[56px]')} data-testid="scan-next">
              Next customer
            </button>
            <OrderDetail docId={orderId} embedded />
          </>
        ) : (
          <div className="space-y-4">
            <QrCamera onRead={onRead} last={last} />
            {error ? (
              <p className="text-[15px] text-[#B42318] text-center" role="alert">{error}</p>
            ) : (
              <p className="text-[15px] text-muted text-center">Point at the customer&apos;s QR or the bag tag.</p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const id = orderIdFromScan(manual) ?? (/^\d+$/.test(manual.trim()) ? `SBH-${manual.trim().padStart(4, '0')}` : null)
                if (id) open(id, pickupCodeFromScan(manual))
                else setError('Type an order code like SBH-0123.')
              }}
              className="flex gap-2"
            >
              <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Or type SBH-0123" className="flex-1 min-w-0 border border-line rounded-xl bg-white px-4 min-h-[48px] text-base" aria-label="Order code" data-testid="scan-manual" />
              <button type="submit" className={darkButton}>Open</button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
