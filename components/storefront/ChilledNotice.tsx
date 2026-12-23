'use client'

import { cn } from '@/lib/utils/cn'
import { useStorefrontSettings } from './StorefrontSettings'

/** The chilled-item notice; its text is a shop setting. */
export default function ChilledNotice({ className, title }: { className?: string; title?: string }) {
  const s = useStorefrontSettings()
  return (
    <div className={cn('flex gap-2 items-start bg-[#EAF3F8] border border-[#C9DFEC] text-[#1F4A63] px-3 py-2 text-xs leading-relaxed', className)} data-testid="chilled-notice" role="note">
      <span aria-hidden="true">❄</span>
      <span>
        {title && <strong className="block font-semibold">{title}</strong>}
        {s.chilledNoticeEn}
      </span>
    </div>
  )
}
