'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils/cn'
import { refreshAdmin } from '@/lib/admin/live'

const TRIGGER = 70
/** Pages with things being typed in: a pull must not touch them. */
const FORMS = /^\/admin\/(products\/.+|settings|promos|users|drafts)/

function isInstalled(): boolean {
  return (navigator as { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches
}

/** An app opened from the Home Screen has no pull-to-refresh of its own
 *  (iPhone, iPad). In a normal browser tab the browser's own one stays. */
export default function PullToRefresh() {
  const pathname = usePathname()
  const [pull, setPull] = useState(0)
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle')
  const busy = useRef(false)

  useEffect(() => {
    if (!isInstalled() || FORMS.test(pathname)) return
    const root = document.documentElement
    const before = root.style.overscrollBehaviorY
    root.style.overscrollBehaviorY = 'contain' // Android: not two at once
    let start: { x: number; y: number } | null = null
    let distance = 0
    let hide: ReturnType<typeof setTimeout> | undefined

    const reset = () => {
      start = null
      distance = 0
      setPull(0)
    }
    const onStart = (e: TouchEvent) => {
      start = null
      if (busy.current || e.touches.length !== 1 || window.scrollY > 0) return
      for (let el = e.target as Element | null; el && el !== document.body; el = el.parentElement) {
        if (el.scrollTop > 0 || el.getAttribute('role') === 'dialog') return
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    }
    const onMove = (e: TouchEvent) => {
      if (!start) return
      const dy = e.touches[0].clientY - start.y
      const dx = Math.abs(e.touches[0].clientX - start.x)
      if (e.touches.length !== 1 || window.scrollY > 0 || (distance === 0 && dx > Math.abs(dy))) return reset()
      distance = Math.max(0, Math.min(110, dy * 0.5))
      setPull(distance)
    }
    const onEnd = async () => {
      const go = !!start && distance >= TRIGGER
      reset()
      if (!go || busy.current) return
      busy.current = true
      clearTimeout(hide)
      setState('busy')
      const [r] = await Promise.allSettled([refreshAdmin(), new Promise((f) => setTimeout(f, 500))])
      busy.current = false
      setState(r.status === 'fulfilled' ? 'done' : 'failed')
      hide = setTimeout(() => setState('idle'), r.status === 'fulfilled' ? 1200 : 4000)
    }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: true })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', reset)
    return () => {
      root.style.overscrollBehaviorY = before
      clearTimeout(hide)
      setPull(0)
      setState('idle')
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', reset)
    }
  }, [pathname])

  const visible = pull > 8 || state !== 'idle'
  const text =
    pull > 8 ? (pull >= TRIGGER ? 'Let go to refresh' : 'Pull to refresh')
    : state === 'busy' ? 'Refreshing…'
    : state === 'failed' ? 'Could not refresh. Check your connection.'
    : 'Up to date'
  return (
    <div className="fixed z-[70] top-16 md:top-4 inset-x-0 md:left-[220px] flex justify-center pointer-events-none" role="status" data-testid="pull-refresh">
      {visible && (
        <span
          className={cn('inline-flex items-center gap-2 rounded-full border px-4 min-h-[40px] text-sm font-medium shadow-sm', state === 'failed' && pull <= 8 ? 'bg-[#FEF3F2] border-[#FEF3F2] text-[#B42318]' : 'bg-white border-line text-ink')}
          style={{ transform: `translateY(${pull * 0.4}px)` }}
        >
          {(state === 'busy' || pull > 8) && (
            <span
              aria-hidden="true"
              className={cn('w-4 h-4 rounded-full border-2 border-line border-t-ink', state === 'busy' && 'animate-spin')}
              style={state === 'busy' ? undefined : { transform: `rotate(${pull * 4}deg)` }}
            />
          )}
          {text}
        </span>
      )}
    </div>
  )
}
