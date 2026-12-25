import crypto from 'crypto'
import * as webpush from 'web-push' // (no default export since v4)
import { getAdminDb } from '@/lib/firebase/admin'
import { getServerSecret } from '@/lib/serverSecret'
import { SITE_URL } from '@/lib/site'

// Phone / iPad / computer notifications for the shop's own staff (Web Push):
// they arrive with the admin closed. Free, no outside account. Each device
// that switches order alerts on is one pushSubscriptions doc, which only
// the server can read (Firestore rules deny it to every browser).
//
// The signing (VAPID) key is derived from the server secret, like the other
// internal keys (lib/serverSecret.ts), so there is nothing to set in
// Vercel. If that secret is ever replaced, devices re-subscribe by
// themselves the next time the admin is opened.

const COLLECTION = 'pushSubscriptions'
const MAX_DEVICES = 20

let keys: { publicKey: string; privateKey: string } | null = null
export function vapidKeys() {
  if (keys) return keys
  const ecdh = crypto.createECDH('prime256v1')
  for (let i = 0; ; i++) {
    try {
      ecdh.setPrivateKey(crypto.createHmac('sha256', getServerSecret()).update(`web-push-vapid:${i}`).digest())
      break
    } catch (e) {
      if (i > 5) throw e // (a digest outside the curve's range: practically never)
    }
  }
  const priv = ecdh.getPrivateKey()
  keys = {
    publicKey: ecdh.getPublicKey().toString('base64url'),
    privateKey: Buffer.concat([Buffer.alloc(32 - priv.length), priv]).toString('base64url'),
  }
  return keys
}

export interface DeviceSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

/** The browsers' own push services: the server never calls any other address. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/]

export function parseSubscription(value: unknown): DeviceSubscription | null {
  const v = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null
  if (!v || typeof v.endpoint !== 'string' || v.endpoint.length > 1000) return null
  const { p256dh, auth } = v.keys ?? {}
  const b64 = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{16,200}=*$/.test(x)
  if (!b64(p256dh) || !b64(auth)) return null
  try {
    const u = new URL(v.endpoint)
    if (u.protocol !== 'https:' || u.port || u.username || !PUSH_HOSTS.some((h) => h.test(u.hostname))) return null
  } catch {
    return null
  }
  return { endpoint: v.endpoint, keys: { p256dh, auth } }
}

const docId = (endpoint: string) => crypto.createHash('sha256').update(endpoint).digest('hex')

export async function saveDevice(uid: string, sub: DeviceSubscription) {
  await getAdminDb().collection(COLLECTION).doc(docId(sub.endpoint)).set({ uid, ...sub, savedAt: new Date().toISOString() })
}

export async function removeDevice(endpoint: string) {
  await getAdminDb().collection(COLLECTION).doc(docId(endpoint)).delete()
}

export interface PushMessage {
  title: string
  body: string
  /** Page to open, e.g. /admin/orders/SBH-0042. */
  path: string
  /** A later message with the same tag replaces the earlier one. */
  tag: string
}

async function send(sub: DeviceSubscription, message: PushMessage): Promise<boolean> {
  try {
    const { publicKey, privateKey } = vapidKeys()
    await webpush.sendNotification(sub, JSON.stringify(message), {
      vapidDetails: { subject: SITE_URL, publicKey, privateKey },
      TTL: 6 * 3600,
      urgency: 'high',
      timeout: 8000,
    })
    return true
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode
    // Gone (alerts switched off, app removed) or signed with an old key.
    if (status === 404 || status === 410 || status === 403) await removeDevice(sub.endpoint).catch(() => {})
    else console.error('[push] send failed:', status ?? (error instanceof Error ? error.message : error))
    return false
  }
}

export const pushToDevice = send

/** Every signed-up device of everyone still on the admin list. Never
 *  throws: an alert must never affect the order it is about. */
export async function pushToOwners(message: PushMessage): Promise<number> {
  try {
    const db = getAdminDb()
    const snap = await db.collection(COLLECTION).orderBy('savedAt', 'desc').limit(MAX_DEVICES).get()
    if (snap.empty) return 0
    const uids = [...new Set(snap.docs.map((d) => String(d.get('uid'))))]
    const admins = new Set((await db.getAll(...uids.map((u) => db.collection('admins').doc(u)))).filter((d) => d.exists).map((d) => d.id))
    const sent = await Promise.all(
      snap.docs.map(async (d) => {
        // Someone removed from the admin list stops getting orders.
        if (!admins.has(String(d.get('uid')))) return d.ref.delete().then(() => false)
        const sub = parseSubscription(d.data())
        return sub ? send(sub, message) : false
      }),
    )
    return sent.filter(Boolean).length
  } catch (error) {
    console.error('[push] failed:', error)
    return 0
  }
}
