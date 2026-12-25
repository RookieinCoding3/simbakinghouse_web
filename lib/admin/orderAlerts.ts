'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { turnOffPush, turnOnPush, type PushState } from './devicePush'

// New-order and new-receipt alerts for the admin. Open: a live Firestore
// listener on orders changed since this page opened, and a short chime (Web
// Audio, no sound file). Closed or in the background: a push notification
// to this device (devicePush.ts). Off until Sim switches it on —
// browsers only allow sound and notifications after a tap anyway.
const PREF_KEY = 'sbh-admin-alerts'

export interface OrderAlert {
  id: string
  orderId: string
  kind: 'new-order' | 'receipt'
  text: string
  at: number
}

let audio: AudioContext | null = null

/** A soft two-note chime. Must first be unlocked by a tap (enableAlerts). */
export function playChime() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const t0 = audio.currentTime
    ;[880, 1318.5].forEach((freq, i) => {
      const osc = audio!.createOscillator()
      const gain = audio!.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const start = t0 + i * 0.18
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6)
      osc.connect(gain).connect(audio!.destination)
      osc.start(start)
      osc.stop(start + 0.65)
    })
  } catch {
    // No audio on this device: the on-screen alert still shows.
  }
}

function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === '1'
  } catch {
    return false
  }
}

export function useOrderAlerts(signedIn: boolean) {
  const [enabled, setEnabled] = useState(false)
  const [alerts, setAlerts] = useState<OrderAlert[]>([])
  const seenReceipts = useRef(new Map<string, string>())
  const enabledRef = useRef(false)
  const [push, setPush] = useState<PushState | null>(null)
  const pushRef = useRef<PushState | null>(null)
  const showPush = useCallback((s: PushState | null) => {
    pushRef.current = s
    setPush(s)
  }, [])

  useEffect(() => {
    const on = readPref()
    setEnabled(on)
    enabledRef.current = on
  }, [])

  const toggle = useCallback(async () => {
    const next = !enabledRef.current
    if (next) {
      playChime() // this tap unlocks audio for later alerts
    }
    enabledRef.current = next
    setEnabled(next)
    try {
      localStorage.setItem(PREF_KEY, next ? '1' : '0')
    } catch {}
    if (next) showPush(await turnOnPush({ ask: true, hello: true }))
    else {
      showPush(null)
      await turnOffPush()
    }
  }, [showPush])

  // Keeps this device signed up (browsers renew or drop subscriptions).
  useEffect(() => {
    if (signedIn && readPref()) turnOnPush({ ask: false, hello: false }).then(showPush)
  }, [signedIn, showPush])

  const dismiss = useCallback((id: string) => setAlerts((a) => a.filter((x) => x.id !== id)), [])

  useEffect(() => {
    if (!signedIn) return
    const since = new Date().toISOString()
    let first = true
    const q = query(collection(db, 'orders'), where('updatedAt', '>=', since), orderBy('updatedAt', 'asc'))
    return onSnapshot(
      q,
      (snap) => {
        const fresh: OrderAlert[] = []
        for (const ch of snap.docChanges()) {
          const o = ch.doc.data() as Record<string, unknown>
          const orderId = String(o.orderId ?? ch.doc.id)
          const name = String(o.customerName ?? '')
          const created = typeof o.createdAt === 'string' ? o.createdAt : ''
          const receiptAt = typeof o.receiptUploadedAt === 'string' ? o.receiptUploadedAt : ''
          if (ch.type === 'added' && created >= since) {
            const total = Number(o.estimatedTotal ?? 0).toFixed(2)
            fresh.push({ id: `${ch.doc.id}:new`, orderId, kind: 'new-order', text: `New order ${orderId} · ${name} · RM ${total}`, at: Date.now() })
          }
          if (o.paymentStatus === 'receipt_uploaded' && receiptAt >= since && seenReceipts.current.get(ch.doc.id) !== receiptAt) {
            seenReceipts.current.set(ch.doc.id, receiptAt)
            fresh.push({ id: `${ch.doc.id}:rcpt:${receiptAt}`, orderId, kind: 'receipt', text: `Receipt uploaded for ${orderId} · ${name}`, at: Date.now() })
          }
        }
        first = false
        if (!fresh.length) return
        setAlerts((a) => [...fresh, ...a].slice(0, 5))
        if (!enabledRef.current) return
        playChime()
        // With push on, the server's notification is already on its way.
        if (pushRef.current !== 'on' && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
          for (const f of fresh) {
            try {
              new Notification(f.kind === 'new-order' ? 'New order' : 'Payment receipt', { body: f.text, tag: f.id })
            } catch {}
          }
        }
      },
      () => {
        // Listener error (offline): the order list has its own retry.
        void first
      },
    )
  }, [signedIn])

  return { enabled, toggle, alerts, dismiss, push }
}
