import { getAdminDb } from '@/lib/firebase/admin'
import { withContentionRetry } from '@/lib/server/contention'
import { GLOBAL_MAX, GLOBAL_WINDOW_MS, RateLimitExceeded } from '@/lib/orderRateLimit'

// Order numbers come from one shared counter. When everyone orders at the
// same second, giving each order its own turn at that counter makes them all
// wait for each other until nobody gets through. So whoever is waiting on
// this server is served together: one short transaction takes numbers for
// all of them. It also keeps the shop-wide limit (GLOBAL_MAX a minute).

interface Waiting {
  resolve: (n: number) => void
  reject: (e: unknown) => void
}

const waiting: Waiting[] = []
let running = false
let fullUntil = 0

/** Throws straight away, without any database work, while the shop is known
 *  to have reached this minute's limit. */
export function refuseIfCrowded(now = Date.now()) {
  if (now < fullUntil) throw new RateLimitExceeded('global', fullUntil - now)
}

export function takeOrderNumber(): Promise<number> {
  return new Promise((resolve, reject) => {
    waiting.push({ resolve, reject })
    void serve()
  })
}

async function serve() {
  if (running) return
  running = true
  while (waiting.length) {
    const group = waiting.splice(0)
    try {
      const { first, granted, windowEnds } = await withContentionRetry(() => take(group.length), 8)
      if (granted < group.length) fullUntil = windowEnds
      group.forEach((w, i) => (i < granted ? w.resolve(first + i) : w.reject(new RateLimitExceeded('global', Math.max(1000, windowEnds - Date.now())))))
    } catch (error) {
      group.forEach((w) => w.reject(error))
    }
  }
  running = false
}

function take(wanted: number) {
  const db = getAdminDb()
  const ref = db.collection('counters').doc('orders')
  return db.runTransaction(async (tx) => {
    const now = Date.now()
    const data = (await tx.get(ref)).data() as { seq?: number; minute?: { count: number; windowStart: number } } | undefined
    const seq = data?.seq ?? 0
    const minute = data?.minute && now - data.minute.windowStart < GLOBAL_WINDOW_MS ? data.minute : { count: 0, windowStart: now }
    const granted = Math.min(wanted, Math.max(0, GLOBAL_MAX - minute.count))
    if (granted) tx.set(ref, { seq: seq + granted, minute: { count: minute.count + granted, windowStart: minute.windowStart } }, { merge: true })
    return { first: seq + 1, granted, windowEnds: minute.windowStart + GLOBAL_WINDOW_MS }
  })
}
