import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from './config'
import {
  OPENING_HOURS as DEFAULT_OPENING_HOURS,
  SHOP_OPENS_AT as DEFAULT_SHOP_OPENS_AT,
  SHOP_CLOSES_AT as DEFAULT_SHOP_CLOSES_AT,
  CONTACT_PHONE_NUMBER as DEFAULT_WHATSAPP_NUMBER,
} from '@/lib/site'
import { DEFAULT_PICKUP, readPickupSettings, openingHoursFrom, type PickupSettings } from '@/lib/pickup'

export interface ShopSettings {
  shopOpensAt: string // display, e.g. "6:30 AM"
  shopClosesAt: string // display, e.g. "1:00 PM"
  openingHours: string // e.g. "Daily: 6:30 AM - 1:00 PM"
  whatsappNumber: string // 60XXXXXXXXX
  /** Storage path (not a URL — the file isn't public), or null if none uploaded yet. */
  duitNowQrPath: string | null
  /** Shown on chilled products and in a cart that has one. */
  chilledNoticeEn: string
  /** Pickup slots (lib/pickup.ts). The opening hours above follow its
   *  morning session once Sim has saved it. */
  pickup: PickupSettings
}

// Neutral defaults: they say nothing about the shop's own fridges or
// procedures (docs/OWNER-TO-CONFIRM.md); Sim edits them in Settings.
export const DEFAULT_CHILLED_NOTICE_EN = 'Chilled item: it needs to stay cold. Please collect it soon after we tell you it is ready, and bring a cool bag if you are travelling far.'

export const DEFAULT_SETTINGS: ShopSettings = {
  shopOpensAt: DEFAULT_SHOP_OPENS_AT,
  shopClosesAt: DEFAULT_SHOP_CLOSES_AT,
  openingHours: DEFAULT_OPENING_HOURS,
  whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
  duitNowQrPath: null,
  chilledNoticeEn: DEFAULT_CHILLED_NOTICE_EN,
  pickup: DEFAULT_PICKUP,
}

const SETTINGS_DOC = doc(db, 'settings', 'shop')

/**
 * Reads settings/shop, the live source of truth for hours/WhatsApp/QR once
 * the owner has saved it once in /admin/settings. Falls back to the
 * lib/site.ts constants — used both server-side (this is the same public
 * client SDK fetchProducts() already uses from a Server Component) and
 * client-side. Never throws: a settings-read failure should never break a
 * page that just needs to show opening hours.
 */
export async function fetchShopSettings(): Promise<ShopSettings> {
  try {
    const snap = await getDoc(SETTINGS_DOC)
    if (!snap.exists()) return DEFAULT_SETTINGS
    return parseShopSettings(snap.data())
  } catch {
    return DEFAULT_SETTINGS
  }
}

/** settings/shop → ShopSettings (shared with the Admin SDK readers). */
export function parseShopSettings(data: Record<string, unknown> | undefined): ShopSettings {
  if (!data) return DEFAULT_SETTINGS
  const legacyOpens = typeof data.shopOpensAt === 'string' ? data.shopOpensAt : DEFAULT_SETTINGS.shopOpensAt
  const legacyCloses = typeof data.shopClosesAt === 'string' ? data.shopClosesAt : DEFAULT_SETTINGS.shopClosesAt
  const pickup = readPickupSettings(data.pickup, { opensAt: legacyOpens, closesAt: legacyCloses })
  const hours = data.pickup ? openingHoursFrom(pickup) : null
  return {
    shopOpensAt: hours?.opensAt ?? legacyOpens,
    shopClosesAt: hours?.closesAt ?? legacyCloses,
    openingHours: hours?.openingHours ?? (typeof data.openingHours === 'string' ? data.openingHours : DEFAULT_SETTINGS.openingHours),
    whatsappNumber: typeof data.whatsappNumber === 'string' ? data.whatsappNumber : DEFAULT_SETTINGS.whatsappNumber,
    duitNowQrPath: typeof data.duitNowQrPath === 'string' ? data.duitNowQrPath : null,
    chilledNoticeEn: typeof data.chilledNoticeEn === 'string' && data.chilledNoticeEn.trim() ? data.chilledNoticeEn : DEFAULT_CHILLED_NOTICE_EN,
    pickup,
  }
}

/** Admin-only write (settings/{id} Firestore rule requires isAdmin()). */
export async function saveShopSettings(settings: Partial<ShopSettings>) {
  await setDoc(SETTINGS_DOC, settings, { merge: true })
}
