'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/**
 * A QR code of the Order Code (e.g. "SBH-0123"): what the admin's scanner
 * reads at the counter, and what is printed on the bag tag. Only the code is
 * encoded — no link or token — so a photo of a bag reveals nothing.
 */
export default function PickupQr({ orderId, size = 220, className }: { orderId: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    QRCode.toDataURL(orderId, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' })
      .then(setSrc)
      .catch(() => setSrc(null))
  }, [orderId, size])
  if (!src) return <div style={{ width: size, height: size }} className={`bg-sand animate-pulse ${className ?? ''}`} aria-hidden="true" />
  // eslint-disable-next-line @next/next/no-img-element -- generated data URL
  return <img src={src} width={size} height={size} alt={`Pickup QR code for order ${orderId}`} className={className} data-testid="pickup-qr" />
}
