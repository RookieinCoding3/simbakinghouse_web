import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

export const metadata: Metadata = { title: 'Page not found | Sim Baking House' }

// Any address no other page answers. With two root layouts (shop, admin)
// Next only shows our not-found page from inside one of them.
// Kept once built, so robots trying the same wrong address cost nothing.
export const revalidate = 86400
export const generateStaticParams = () => []

export default function Missing() {
  notFound()
}
