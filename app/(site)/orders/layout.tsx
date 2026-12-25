import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Your orders | Sim Baking House',
  robots: { index: false, follow: false },
}

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return children
}
