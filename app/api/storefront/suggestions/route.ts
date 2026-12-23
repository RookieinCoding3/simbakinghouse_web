import { NextResponse } from 'next/server'
import { getProducts } from '@/lib/server/catalog'
import { coPurchasedIds } from '@/lib/server/frequentlyBought'
import { suggestFor } from '@/lib/storefront/suggest'

// GET ?ids=a,b → up to 2 products for the cart's "Often baked with" strip.
// Public data only: product cards, chosen with co-purchase counts that are
// computed and kept on the server (lib/server/frequentlyBought.ts).
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get('ids') ?? '')
    .split(',')
    .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id))
    .slice(0, 50)
  if (ids.length === 0) return NextResponse.json({ products: [] })
  try {
    const [products, together] = await Promise.all([getProducts(), coPurchasedIds()])
    return NextResponse.json(
      { products: suggestFor(ids, products, together) },
      { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } },
    )
  } catch {
    return NextResponse.json({ products: [] })
  }
}
