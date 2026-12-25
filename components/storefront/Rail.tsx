'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils/cn'

/** A row that swipes sideways on a phone or iPad and has arrows for a mouse.
 *  The next card always shows at the edge, so it's clear there is more. */
export default function Rail({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)
  const [edge, setEdge] = useState({ start: true, end: true })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
    read()
    el.addEventListener('scroll', read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', read)
      ro.disconnect()
    }
  }, [])

  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  const arrow = 'w-11 h-11 rounded-full border border-espresso/25 flex items-center justify-center transition-opacity disabled:opacity-30'
  return (
    <div>
      <ul
        ref={ref}
        aria-label={label}
        className="flex gap-3 sm:gap-5 overflow-x-auto no-scrollbar snap-x scroll-pl-4 sm:scroll-pl-0 -mx-4 px-4 sm:mx-0 sm:px-0"
      >
        {children}
      </ul>
      {!(edge.start && edge.end) && (
        <div className="hidden md:flex justify-end gap-2 mt-6 text-espresso">
          <button type="button" onClick={() => go(-1)} disabled={edge.start} aria-label={`${label}: back`} className={arrow}>
            <Chevron className="rotate-180" />
          </button>
          <button type="button" onClick={() => go(1)} disabled={edge.end} aria-label={`${label}: more`} className={arrow}>
            <Chevron />
          </button>
        </div>
      )}
    </div>
  )
}

function Chevron({ className }: { className?: string }) {
  return (
    <svg className={cn('w-4 h-4', className)} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3l5 5-5 5" />
    </svg>
  )
}
