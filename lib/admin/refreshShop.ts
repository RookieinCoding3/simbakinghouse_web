'use client'

import { adminFetch } from './api'

let timer: ReturnType<typeof setTimeout> | undefined

/** Ask the shop to show what was just saved. Several quick taps make one request. */
export function refreshShopSoon() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    adminFetch('/api/admin/shop/refresh', { method: 'POST' }).catch(() => {})
  }, 600)
}
