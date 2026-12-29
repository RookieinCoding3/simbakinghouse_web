import { revalidatePath, revalidateTag } from 'next/cache'

/**
 * Shop pages are kept for 5 minutes. Call this after saving anything they
 * show, so the next visitor gets the new version. Never fails the save it
 * follows: at worst the change shows up within the 5 minutes.
 */
export function refreshShop() {
  try {
    revalidateTag('catalog')
    revalidatePath('/', 'layout')
  } catch (error) {
    console.error('[refreshShop] failed:', error)
  }
}
