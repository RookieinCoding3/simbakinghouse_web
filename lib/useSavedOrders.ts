'use client'

import { useCallback, useEffect, useState } from 'react'
import type { PublicOrderView } from '@/types/order'
import { savedOrders, markOrderClosed } from './orderLinks'
import { isOpenOrder } from './orderProgress'

export type SavedOrder = PublicOrderView & { token: string }

/** The orders saved in this browser, newest first, with their live status.
 *  `openOnly` skips the ones already known to be finished. null = loading. */
export function useSavedOrders({ openOnly = false, paused = false } = {}) {
  const [orders, setOrders] = useState<SavedOrder[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    const saved = savedOrders().filter((s) => !openOnly || !s.closed)
    let missed = false
    const found = await Promise.all(
      saved.map(async ({ orderId, token }): Promise<SavedOrder | null> => {
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}?t=${encodeURIComponent(token)}`, { cache: 'no-store' })
          if (res.status === 404) {
            markOrderClosed(orderId)
            return null
          }
          if (!res.ok) throw new Error()
          const order = (await res.json()) as PublicOrderView
          if (!isOpenOrder(order)) markOrderClosed(orderId)
          return { ...order, token }
        } catch {
          missed = true
          return null
        }
      }),
    )
    setFailed(missed)
    setOrders(
      found
        .filter((o): o is SavedOrder => o !== null && (!openOnly || isOpenOrder(o)))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    )
  }, [openOnly])

  useEffect(() => {
    if (paused) return
    load()
    const onShow = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load, paused])

  return { orders, failed, reload: load }
}
