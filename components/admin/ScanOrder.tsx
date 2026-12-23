'use client'

import { useEffect, useRef, useState } from 'react'
import OrderDetail from './OrderDetail'

/** "SBH-0123" from a scanned pickup QR / bag tag (or an order link). */
export function orderIdFromScan(text: string): string | null {
  const m = text.trim().toUpperCase().match(/SBH-\d{4,}/)
  return m ? m[0] : null
}

/**
 * Camera scanner for pickup QR codes (html5-qrcode, loaded only when
 * opened). A scan opens that order right here, with its payment status and
 * a one-tap Mark collected.
 */
export default function ScanOrder({ onClose }: { onClose: () => void }) {
  const [orderId, setOrderId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [manual, setManual] = useState('')
  const regionId = 'sbh-qr-region'
  const scanner = useRef<{ stop: () => Promise<void>; clear: () => void; isScanning?: boolean } | null>(null)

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
            s.stop().catch(() => {}).finally(() => setOrderId(id))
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
  }, [orderId])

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
            <OrderDetail docId={orderId} embedded />
            <button onClick={() => { setOrderId(null); setError(null) }} className="mt-6 w-full min-h-[48px] border border-ink text-ink text-sm font-semibold">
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
                if (id) setOrderId(id)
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
