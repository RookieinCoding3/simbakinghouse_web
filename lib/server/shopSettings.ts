import { getAdminDb } from '@/lib/firebase/admin'
import { parseShopSettings, type ShopSettings } from '@/lib/firebase/settings'

/**
 * settings/shop read with the Admin SDK, for server routes that decide
 * something with it (pickup slots, the DuitNow QR). Unlike the public
 * fetchShopSettings it throws on a failed read instead of quietly using
 * defaults, so an order is never checked against the wrong slots.
 */
export async function readShopSettingsAdmin(): Promise<ShopSettings> {
  const snap = await getAdminDb().collection('settings').doc('shop').get()
  return parseShopSettings(snap.exists ? snap.data() : undefined)
}
