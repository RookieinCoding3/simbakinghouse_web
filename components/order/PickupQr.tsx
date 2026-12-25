'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/**
 * What the admin's scanner reads at the counter. On the customer's page it
 * is "SBH-0123.<pickup code>", which completes the order when scanned; on
 * the bag tag (no pickupCode) just the order code, so a photo of a bag is
 * no use to anyone.
 */
export default function PickupQr({ orderId, pickupCode, size = 220, className }: { orderId: string; pickupCode?: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    QRCode.toDataURL(pickupCode ? `${orderId}.${pickupCode}` : orderId, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' })
      .then(setSrc)
      .catch(() => setSrc(null))
  }, [orderId, pickupCode, size])
  if (!src) return <div style={{ width: size, height: size }} className={`bg-sand animate-pulse ${className ?? ''}`} aria-hidden="true" />
  // eslint-disable-next-line @next/next/no-img-element -- generated data URL
  return <img src={src} width={size} height={size} alt={`Pickup QR code for order ${orderId}`} className={className} data-testid="pickup-qr" />
}
