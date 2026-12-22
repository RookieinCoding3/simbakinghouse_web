export interface CartItem {
  productId: string
  name: string
  imageUrl: string
  /** RM. Every line sold online has a price. */
  unitPrice: number
  qty: number
  /** Absent in carts saved before sell units existed = the product's first size. */
  sellUnitId?: string
  sellUnitLabel?: string
  /** Display only (taken from the product when added). */
  chilled?: boolean
}

/** One cart line per product AND size. */
export function cartLineKey(item: Pick<CartItem, 'productId' | 'sellUnitId'>): string {
  return `${item.productId}::${item.sellUnitId ?? ''}`
}
