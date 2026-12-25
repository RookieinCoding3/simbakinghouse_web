'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { adminFetch, AdminApiError } from '@/lib/admin/api'
import { orderIdFromScan, pickupCodeFromScan } from '@/lib/admin/scanText'
import OrderDetail from './OrderDetail'
import { notifyAdminChanged } from './AdminShell'

type Outcome = { tone: 'busy' | 'done' | 'warn'; title: string; text: string }

/**
 * Camera scanner for pickup QR codes (html5-qrcode, loaded only when
 * opened). The customer's own pickup QR completes a paid, ready order by
 * itself; anything else (not paid, not ready, already collected, a copied
 * code) shows a warning. A bag tag or typed code only opens the order, with
 * a Mark collected button.
 */
export default function ScanOrder({ onClose }: { onClose: () => void }) {
  const [orderId, setOrderId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [manual, setManual] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const regionId = 'sbh-qr-region'
  const scanner = useRef<{ stop: () => Promise<void>; clear: () => void; isScanning?: boolean } | null>(null)

  const open = useCallback(async (id: string, code: string | null) => {
    setOutcome(code ? { tone: 'busy', title: 'Checking…', text: '' } : null)
    setOrderId(id)
    if (!code) return
    try {
      const r = await adminFetch<{ unchanged?: boolean }>(`/api/admin/orders/${encodeURIComponent(id)}/transition`, { method: 'POST', body: JSON.stringify({ to: 'collected', pickupCode: code }) })
      if (r.unchanged) setOutcome({ tone: 'warn', title: 'Already collected', text: 'This order was handed over before. Do not give it out again.' })
      else {
        setOutcome({ tone: 'done', title: '✓ Done, marked collected', text: 'Hand over the items below.' })
        notifyAdminChanged()
      }
    } catch (e) {
      setOutcome({ tone: 'warn', title: 'Not completed', text: e instanceof AdminApiError ? e.message : 'No connection. Check the order below, then mark it collected by hand.' })
    }
  }, [])

  useEffect(() => {
    if (orderId) return
    let cancelled = false
    ;(async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode')
        if (cancelled) return
        const s = new Html5Qrcode(regionId, { verbose: false })
        scanner.current = s as unknown as typeof scanner.current
        await s.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (text) => {
            const id = orderIdFromScan(text)
            if (!id) return setError(`That QR isn't an order code (${text.slice(0, 40)}).`)
            s.stop().catch(() => {}).finally(() => open(id, pickupCodeFromScan(text)))
          },
          () => {},
        )
      } catch {
        if (!cancelled) setError('Could not open the camera. Allow camera access, or type the order code below.')
      }
    })()
    return () => {
      cancelled = true
      const s = scanner.current
      scanner.current = null
      if (s?.isScanning) s.stop().catch(() => {})
    }
  }, [orderId, open])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[80] bg-ink/60 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label="Scan order QR">
      <div className="bg-paper w-full md:max-w-2xl max-h-[95dvh] overflow-y-auto rounded-t-2xl md:rounded-2xl p-4 md:p-6" data-testid="scan-modal">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-ink">{orderId ? orderId : 'Scan order QR'}</h2>
          <button onClick={onClose} className="w-11 h-11 rounded-full border border-line text-ink" aria-label="Close scanner">
            ✕
          </button>
        </div>
        {orderId ? (
          <>
            {outcome && (
              <div
                role={outcome.tone === 'warn' ? 'alert' : 'status'}
                className={`mb-5 p-4 border-2 ${outcome.tone === 'done' ? 'border-[#1F7A4D] bg-[#EEF7F1] text-[#1F5E3B]' : outcome.tone === 'warn' ? 'border-[#B42318] bg-[#FEF3F2] text-[#B42318]' : 'border-line text-muted'}`}
                data-testid="scan-outcome"
              >
                <p className="text-lg font-semibold">{outcome.title}</p>
                {outcome.text && <p className="text-sm mt-1">{outcome.text}</p>}
              </div>
            )}
            <OrderDetail docId={orderId} embedded />
            <button onClick={() => { setOrderId(null); setOutcome(null); setManual(''); setError(null) }} className="mt-6 w-full min-h-[48px] border border-ink text-ink text-sm font-semibold">
              Scan another
            </button>
          </>
        ) : (
          <div className="space-y-4">
            <div id={regionId} className="w-full aspect-square max-w-sm mx-auto bg-ink/90 overflow-hidden rounded-lg" />
            <p className="text-sm text-muted text-center">Point the camera at the customer&apos;s pickup QR or the bag tag.</p>
            {error && <p className="text-sm text-[#B42318] text-center" role="alert">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const id = orderIdFromScan(manual) ?? (/^\d+$/.test(manual.trim()) ? `SBH-${manual.trim().padStart(4, '0')}` : null)
                if (id) open(id, pickupCodeFromScan(manual))
                else setError('Type an order code like SBH-0123.')
              }}
              className="flex gap-2"
            >
              <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Or type SBH-0123" className="flex-1 border border-line bg-white px-3 min-h-[48px] text-base" aria-label="Order code" data-testid="scan-manual" />
              <button type="submit" className="bg-ink text-paper px-5 text-sm font-semibold">Open</button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
