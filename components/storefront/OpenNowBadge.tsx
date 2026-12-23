'use client'

import { useEffect, useState } from 'react'
import { storeStatus } from '@/lib/admin/storeStatus'

/** "Open now · until 1:00 PM" / "Closed · opens 6:30 AM", worked out in the
 *  browser (the page itself is cached) in Malaysian time. */
export default function OpenNowBadge({ opensAt, closesAt }: { opensAt: string; closesAt: string }) {
  const [open, setOpen] = useState<boolean | null>(null)
  useEffect(() => {
    const update = () => setOpen(storeStatus(opensAt, closesAt).open)
    update()
    const t = setInterval(update, 60_000)
    return () => clearInterval(t)
  }, [opensAt, closesAt])
  return (
    <p className="inline-flex items-center gap-2 rounded-full bg-paper border border-line px-3 py-1.5 text-xs text-ink" data-testid="hours-badge">
      <span className={open === null ? 'w-2 h-2 rounded-full bg-ink/30' : open ? 'w-2 h-2 rounded-full bg-[#1F7A4D]' : 'w-2 h-2 rounded-full bg-[#B42318]'} aria-hidden="true" />
      {open === null ? 'Open daily' : open ? 'Open now' : 'Closed now'} · {opensAt} – {closesAt}
    </p>
  )
}
