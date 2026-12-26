export interface Product {
  id: string
  name: string
  /** Chinese name (SBH Inventory); '' when not set. */
  nameZh?: string
  /** Product / shelf code (SBH Inventory), for search. */
  code?: string
  /** Storefront collections ticked in the editor (lib/storefront/collections.ts). */
  collections?: string[]
  /** Kept chilled: a notice is shown on the product and in the cart. */
  chilled?: boolean
  /** "You will also need…" (e.g. eggs, butter, a tin): written by Sim, shown on the product. */
  alsoNeed?: string
  alsoNeedZh?: string
  description: string
  /** undefined means no price has been set — show "Ask for price", never hide the card */
  price?: number
  imageUrl: string
  category: string
  featured: boolean
  /** Shown first in the shop and on the home page. Missing = the older
   *  `featured` flag (the two are kept in step by the admin). */
  isBestSeller?: boolean
  /** Lower comes first within best sellers / the rest. Missing = after
   *  every product that has one, then by name. */
  sortOrder?: number
  inStock: boolean
  /** Optional. undefined = stock tracking is off for this product — never
   *  block a sale on it. Never shown to customers, only used by admin
   *  (decremented on the 'collected' transition) — see app/admin/orders. */
  stockCount?: number
  /** Stock is managed in the admin. Missing = false: the product sells
   *  exactly as before, using the manual inStock flag. */
  managedStock?: boolean
  /** Public, derived by the server for managed products only — never a number. */
  stockStatus?: 'in_stock' | 'low' | 'out'
  /** From publicCatalog (SBH Inventory iPad, via Cloud Function). Never a
   *  number: just in stock / low / out / ask us. Wins over the above. */
  availability?: 'in_stock' | 'low' | 'out' | 'ask_us'
  /** Sizes sold online (public). Old products get one default size. */
  sellUnits?: PublicSellUnit[]
  /** Larger wholesale sizes exist — sold in the shop / on WhatsApp only. */
  hasWholesale?: boolean
  /** Web address: /products/<slug>. Saved by the admin on first save and
   *  kept when the product is renamed. Missing = made from the name. */
  slug?: string
  /** Earlier addresses Sim replaced; they redirect to `slug`. */
  previousSlugs?: string[]
  /** One sensory line for the product (Signature Picks, product page). */
  tagline?: string
  /** Shown in Signature Picks on the home page (2–3 at most). */
  isSpotlight?: boolean
  /** Ids of up to 4 products Sim chose for "Goes well with" (product page
   *  and bag). Missing = chosen automatically. */
  goesWith?: string[]
  /** Pack size shown under the name, e.g. "1 kg" or "227 g". */
  weight?: string
  createdAt?: Date
  updatedAt?: Date
  // Mentor-focused fields (optional for backward compatibility)
  mentorNote?: string
  badges?: string[]
  difficultyLevel?: 'beginner' | 'intermediate' | 'advanced'
}

export interface PublicSellUnit {
  id: string
  label: string
  factorMilli: number
  priceSen: number | null
  channel: 'online' | 'wholesale' | 'both'
}

export interface Category {
  id: string
  name: string
  description?: string
  imageUrl?: string
  order?: number
}
