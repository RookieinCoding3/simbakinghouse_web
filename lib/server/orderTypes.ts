import { getAdminDb } from '@/lib/firebase/admin'
import { type OrderTypes } from '@/lib/orderValidation'

/** "My courier collects" (Grab / Lalamove) is hidden until self pickup runs
 *  smoothly. true = offer it again, subject to the iPad setting below; also
 *  put it back in the Terms (Pickup). */
const COURIER_PICKUP_ON = false

/**
 * Which order types the shop has switched on, set on the SBH Inventory iPad
 * (invSettings/app.orderTypes). invSettings is not public, so this reads it
 * with the Admin SDK. Missing doc or field = on, so the shop keeps taking
 * orders before the iPad is set up.
 */
export async function fetchOrderTypes(): Promise<OrderTypes> {
  try {
    const snap = await getAdminDb().collection('invSettings').doc('app').get()
    const t = snap.data()?.orderTypes as Partial<OrderTypes> | undefined
    return {
      pickup: t?.pickup !== false,
      courierPickup: COURIER_PICKUP_ON && t?.courierPickup !== false,
    }
  } catch {
    return { pickup: true, courierPickup: COURIER_PICKUP_ON }
  }
}
