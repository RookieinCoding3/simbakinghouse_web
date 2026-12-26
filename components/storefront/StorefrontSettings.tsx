'use client'

import { createContext, useContext } from 'react'
import { DEFAULT_SETTINGS, type ShopSettings } from '@/lib/firebase/settings'

export type StorefrontSettings = Pick<ShopSettings, 'whatsappNumber' | 'openingHours' | 'chilledNoticeEn'>

const Ctx = createContext<StorefrontSettings>(DEFAULT_SETTINGS)

/** Public shop settings for client components (fetched once by the layout). */
export function StorefrontSettingsProvider({ value, children }: { value: StorefrontSettings; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStorefrontSettings(): StorefrontSettings {
  return useContext(Ctx)
}
