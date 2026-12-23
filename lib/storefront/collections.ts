// Storefront collections. Sim ticks them per product in the editor
// (product doc `collections`); the inventory Cloud Function copies them to
// publicCatalog. A collection with no products is not shown.
export const COLLECTIONS = [
  { id: 'first-time', title: 'First-time bakers', adminLabel: 'Baking for the first time?' },
  { id: 'bundles', title: 'Baking bundles', adminLabel: 'Baking bundles' },
  { id: 'regulars', title: 'Regulars', adminLabel: 'For regulars and home businesses' },
] as const satisfies readonly { id: string; title: string; adminLabel: string }[]

export type CollectionId = (typeof COLLECTIONS)[number]['id']
export const COLLECTION_IDS: readonly string[] = COLLECTIONS.map((c) => c.id)

/** Known ids only, no duplicates, in the table's order. */
export function readCollections(v: unknown): CollectionId[] {
  const set = new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  return COLLECTIONS.map((c) => c.id).filter((id) => set.has(id))
}

/** Products per collection; empty collections are left out. */
export function groupByCollection<P extends { collections?: readonly string[] }>(products: P[]) {
  return COLLECTIONS.map((c) => ({ ...c, products: products.filter((p) => p.collections?.includes(c.id)) })).filter((g) => g.products.length > 0)
}
