import { adminFetch } from './api'

// This device's sign-up for order alerts that arrive with the admin closed
// (Web Push through public/sw.js). Server side: lib/server/ownerPush.ts.

export type PushState = 'on' | 'install-first' | 'blocked' | 'unsupported' | 'failed'

/** iPhone and iPad only allow alerts for an app on the Home Screen. */
function needsInstall(): boolean {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return apple && !window.matchMedia('(display-mode: standalone)').matches
}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Call from a tap when `ask` (browsers only ask for permission then). */
export async function turnOnPush({ ask, hello }: { ask: boolean; hello: boolean }): Promise<PushState> {
  if (!supported()) return needsInstall() ? 'install-first' : 'unsupported'
  try {
    let permission = Notification.permission
    if (permission === 'default' && ask) permission = await Notification.requestPermission()
    if (permission !== 'granted') return needsInstall() ? 'install-first' : 'blocked'
    await navigator.serviceWorker.register('/sw.js')
    const reg = await navigator.serviceWorker.ready
    const { publicKey } = await adminFetch<{ publicKey: string }>('/api/admin/push')
    const key = keyBytes(publicKey)
    let sub = await reg.pushManager.getSubscription()
    const old = sub?.options.applicationServerKey
    if (sub && old && !new Uint8Array(old).every((b, i) => b === key[i])) {
      await sub.unsubscribe()
      sub = null
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    await adminFetch('/api/admin/push', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON(), hello }) })
    return 'on'
  } catch {
    return 'failed'
  }
}

export async function turnOffPush(): Promise<void> {
  if (!supported()) return
  try {
    const sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()
    if (!sub) return
    await adminFetch('/api/admin/push', { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {})
    await sub.unsubscribe()
  } catch {}
}

export const PUSH_HELP: Record<PushState, string> = {
  on: 'Alerts reach this device even when the admin is closed.',
  'install-first': 'To get alerts with the admin closed: tap Share → Add to Home Screen, open SBH Admin from there, then turn alerts on.',
  blocked: 'Notifications are blocked for this site. Allow them in your browser settings, then turn alerts on again.',
  unsupported: 'This browser only alerts while the admin is open.',
  failed: 'Could not set up alerts for when the admin is closed. Turn alerts off and on to try again.',
}
