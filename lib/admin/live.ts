'use client'

import {
  disableNetwork, doc, enableNetwork, getDocFromServer, onSnapshot,
  type DocumentReference, type DocumentSnapshot, type Query, type QuerySnapshot, type Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import type { OrderStatus } from '@/types/order'

// Keeping the admin's live screens really live. When a phone or iPad sleeps
// or shows another app, the database connection can die without telling
// anyone: screens then stay old until the app is closed and opened again.
// So: a fresh connection whenever the admin comes back, on pull-to-refresh,
// and when a saved step doesn't show up by itself.

/** Drops the current connection and opens a new one. Every live screen
 *  carries on by itself and only receives what it missed. */
export function reconnect() {
  // Queued back to back: nothing runs between the two.
  void disableNetwork(db).catch(() => {})
  void enableNetwork(db).catch(() => {})
}

/** Fresh connection + every admin page loads again. Throws if the database
 *  does not answer. */
export async function refreshAdmin(): Promise<void> {
  reconnect()
  window.dispatchEvent(new Event('sbh-admin-changed'))
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      getDocFromServer(doc(db, 'settings', 'shop')),
      new Promise((_, fail) => {
        timer = setTimeout(() => fail(new Error('no answer')), 8000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const AWAY_MS = 3000

/** Refreshes by itself when the admin is shown again or back online. */
export function watchForReturn(): () => void {
  let hiddenAt: number | null = document.visibilityState === 'hidden' ? Date.now() : null
  const again = () => void refreshAdmin().catch(() => {})
  const onVisible = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      return
    }
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt
    hiddenAt = null
    if (away >= AWAY_MS) again()
  }
  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) again()
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('online', again)
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('pageshow', onPageShow)
    window.removeEventListener('online', again)
  }
}

// While there is no connection the SDK answers "nothing here" from its empty
// memory. These two wait for the server before believing that.

export function liveQuery(q: Query, next: (snap: QuerySnapshot) => void, fail: () => void): Unsubscribe {
  let shown = false
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      if (shown ? snap.docChanges().length === 0 : snap.empty && snap.metadata.fromCache) return
      shown = true
      next(snap)
    },
    fail,
  )
}

export function liveDoc(ref: DocumentReference, next: (snap: DocumentSnapshot) => void, fail: () => void): Unsubscribe {
  return onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      if (snap.exists() || !snap.metadata.fromCache) next(snap)
    },
    fail,
  )
}

// Steps saved from this device, so a list still holding the old copy shows
// the order where it is now. Orders only move forward, so once the live copy
// has left `from` the note no longer applies.
const moves = new Map<string, { from: OrderStatus | null; to: OrderStatus }>()

export function noteMoved(docId: string, from: OrderStatus | null, to: OrderStatus) {
  moves.set(docId, { from, to })
}

export function withMoves<T extends { docId: string; status: OrderStatus | null }>(orders: T[]): T[] {
  if (!moves.size) return orders
  return orders.map((o) => {
    const m = moves.get(o.docId)
    return m && m.from === o.status ? { ...o, status: m.to } : o
  })
}
