import type { Product } from '@/types/product'
import ProductCard from './ProductCard'

/** A heading over four products: two by two on a phone, one row on a laptop. */
export default function ProductRow({ title, products }: { title: string; products: Product[] }) {
  return (
    <div data-testid="product-grid">
      <h2 className="font-heading text-espresso text-display-lg lg:text-[3.5rem]">{title}</h2>
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6">
        {products.slice(0, 4).map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  )
}
