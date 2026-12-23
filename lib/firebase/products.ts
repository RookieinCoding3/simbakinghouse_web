import { collection, getDocs, query, orderBy, limit, DocumentData } from 'firebase/firestore'
import { isValidSlug, assignSlugs } from '@/lib/storefront/slug'
import { db } from './config'
import type { Product } from '@/types/product'
import { readPublicSellUnits, isOnline } from '@/lib/inventory/catalog'
import { readCollections } from '@/lib/storefront/collections'
import { onlineUnits, compareForShop } from '@/lib/productView'

/**
 * Mirrors the soft-delete convention the iOS app writes: a missing
 * isActive is treated as active, a missing isDeleted is treated as not-deleted.
 * Only an explicit isActive === false or isDeleted === true hides a product.
 */
export function isProductVisible(data: DocumentData): boolean {
  const isActive = data.isActive !== false
  const isDeleted = data.isDeleted === true
  // Fields set by the SBH Inventory iPad app (absent on older products).
  // 'draft' = quick-added on the iPad, details not filled in yet.
  const hidden = data.showOnWebsite === false || data.status === 'archived' || data.status === 'draft'
  return isActive && !isDeleted && !hidden
}

/**
 * Availability per product id from publicCatalog (written by the
 * inventory Cloud Function; public read). An empty map if it is not set up
 * yet, so the shop falls back to the old inStock flag.
 */
async function fetchAvailability(): Promise<Map<string, Product['availability']>> {
  try {
    const snap = await getDocs(collection(db, 'publicCatalog'))
    const out = new Map<string, Product['availability']>()
    snap.forEach((d) => {
      const a = d.data().availability
      if (a === 'in_stock' || a === 'low' || a === 'out' || a === 'ask_us') out.set(d.id, a)
    })
    return out
  } catch {
    return new Map()
  }
}

function withAvailability(products: Product[], availability: Map<string, Product['availability']>): Product[] {
  return products.map((p) => (availability.has(p.id) ? { ...p, availability: availability.get(p.id) } : p))
}

/**
 * Map Firestore document data to Product object
 * Handles flexible field naming from different database structures
 */
/** Reads the first field that is actually a number, so a genuinely-zero price
 *  isn't confused with "no price set" (which falls through to undefined). */
function readPrice(data: DocumentData): number | undefined {
  for (const value of [data.price, data.Price, data.cost]) {
    if (typeof value === 'number' && !Number.isNaN(value)) return value
  }
  return undefined
}

export function mapDocumentToProduct(docId: string, data: DocumentData): Product {
  return {
    id: docId,
    name: data.name || data.title || data.productName || data.Name || 'Untitled Product',
    nameZh: typeof data.nameZh === 'string' ? data.nameZh : '',
    code: typeof data.code === 'string' ? data.code : '',
    collections: readCollections(data.collections),
    chilled: data.chilled === true,
    alsoNeed: typeof data.alsoNeed === 'string' ? data.alsoNeed : '',
    alsoNeedZh: typeof data.alsoNeedZh === 'string' ? data.alsoNeedZh : '',
    description: data.description || data.desc || data.Description || data.details || '',
    price: readPrice(data),
    imageUrl: data.imageUrl || data.image || data.imageURL || data.photo || data.photoURL || '/images/placeholder-product.jpg',
    category: data.category || data.Category || 'Uncategorized',
    featured: data.featured ?? false,
    ...(typeof data.isBestSeller === 'boolean' && { isBestSeller: data.isBestSeller }),
    ...(typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder) && { sortOrder: data.sortOrder }),
    inStock: data.inStock ?? true,
    // stockQuantity is the older field name (still possibly written by the
    // iOS admin app); stockCount is what Phase 4's web admin uses. Neither
    // defaults to 0 — undefined means tracking is simply off.
    stockCount:
      typeof data.stockCount === 'number'
        ? data.stockCount
        : typeof data.stockQuantity === 'number'
          ? data.stockQuantity
          : undefined,
    managedStock: data.managedStock === true,
    stockStatus: data.stockStatus === 'in_stock' || data.stockStatus === 'low' || data.stockStatus === 'out' ? data.stockStatus : undefined,
    sellUnits: readPublicSellUnits(data).filter(isOnline),
    hasWholesale: data.hasWholesale === true,
    ...(isValidSlug(data.slug) && { slug: data.slug }),
    ...(Array.isArray(data.previousSlugs) && { previousSlugs: data.previousSlugs.filter(isValidSlug) }),
    ...(typeof data.tagline === 'string' && data.tagline.trim() && { tagline: data.tagline.trim() }),
    ...(data.isSpotlight === true && { isSpotlight: true }),
    ...(typeof data.weight === 'string' && data.weight.trim() && { weight: data.weight.trim() }),
    createdAt: data.createdAt?.toDate?.(),
    updatedAt: data.updatedAt?.toDate?.(),
    // Mentor-focused fields (flexible naming support)
    mentorNote: data.mentorNote || data.mentor_note || data.tip,
    badges: Array.isArray(data.badges) ? data.badges : undefined,
    difficultyLevel: data.difficultyLevel || data.difficulty_level || data.difficulty,
  }
}

/**
 * Fetch products from the Firestore 'products' collection
 * @param limitCount - Optional limit on number of products to fetch
 * @returns Promise<Product[]> - Array of product objects
 */
export async function fetchProducts(limitCount?: number): Promise<Product[]> {
  try {
    const productsRef = collection(db, 'products')

    // Build query with orderBy fallback
    let q
    try {
      q = limitCount
        ? query(productsRef, orderBy('name', 'asc'), limit(limitCount))
        : query(productsRef, orderBy('name', 'asc'))
    } catch (orderError) {
      // Fallback to query without orderBy if index doesn't exist
      q = limitCount
        ? query(productsRef, limit(limitCount))
        : productsRef
    }

    const [querySnapshot, availability] = await Promise.all([getDocs(q), fetchAvailability()])

    if (querySnapshot.empty) {
      return []
    }

    const products: Product[] = []
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      if (isProductVisible(data)) {
        products.push(mapDocumentToProduct(doc.id, data))
      }
    })

    // Only what can be bought online: a product with no priced online size
    // is not shown (every product sold online has a price).
    // Each product's web address: the saved slug, else one from its name.
    const slugs = assignSlugs(products)
    return withAvailability(products, availability)
      .filter((p) => onlineUnits(p).length > 0)
      .map((p) => ({ ...p, slug: slugs.get(p.id) }))
      .sort(compareForShop)

  } catch (error: any) {
    throw new Error(`Failed to fetch products from Firestore: ${error.message}`)
  }
}

/**
 * Fetch a single product by ID
 * @param id - The product document ID
 * @returns Promise<Product | null> - Product object or null if not found
 */
export async function fetchProductById(id: string): Promise<Product | null> {
  try {
    const productsRef = collection(db, 'products')
    const [querySnapshot, availability] = await Promise.all([getDocs(productsRef), fetchAvailability()])

    let product: Product | null = null
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      if (doc.id === id && isProductVisible(data)) {
        product = mapDocumentToProduct(doc.id, data)
      }
    })

    return product ? withAvailability([product], availability)[0] : null
  } catch (error: any) {
    return null
  }
}

/**
 * Fetch multiple products by their IDs in a specific order
 * @param ids - Array of product document IDs in desired order
 * @returns Promise<Product[]> - Array of product objects in the specified order
 */
export async function fetchProductsByIds(ids: string[]): Promise<Product[]> {
  try {
    const productsRef = collection(db, 'products')
    const querySnapshot = await getDocs(productsRef)

    // Create a map for quick lookup
    const productMap = new Map<string, Product>()

    querySnapshot.forEach((doc) => {
      const data = doc.data()
      if (ids.includes(doc.id) && isProductVisible(data)) {
        productMap.set(doc.id, mapDocumentToProduct(doc.id, data))
      }
    })

    // Return products in the order specified by ids array
    const products = ids
      .map(id => productMap.get(id))
      .filter((product): product is Product => product !== undefined)

    return products
  } catch (error: any) {
    return []
  }
}
