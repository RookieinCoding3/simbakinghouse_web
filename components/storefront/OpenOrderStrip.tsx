'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { orderPath } from '@/lib/orderLinks'
import { orderProgress } from '@/lib/orderProgress'
import { useSavedOrders } from '@/lib/useSavedOrders'

/** Under the header on every shop page while an order placed in this
 *  browser is still moving: one tap back to it, no account needed. */
export default function OpenOrderStrip() {
  const pathname = usePathname()
  // Not on the order pages themselves, nor in the middle of a checkout.
  const hidden = pathname.startsWith('/order') || pathname === '/checkout'
  const { orders } = useSavedOrders({ openOnly: true, paused: hidden })
  if (hidden || !orders?.length) return null

  // One that needs the customer comes first; else the newest.
  const order = orders.find((o) => orderProgress(o).action) ?? orders[0]
  const { label, action } = orderProgress(order)
  const more = orders.length - 1
  return (
    <aside aria-label="Your open order" className="bg-espresso text-canvas" data-testid="open-order-strip">
      <div className="max-w-shop mx-auto px-4 sm:px-6 flex items-center gap-4 text-[14px]">
        <Link href={orderPath(order.orderId, order.token)} prefetch={false} className="flex-1 min-w-0 min-h-[52px] py-2 flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-medium">{label}</span>
            <span className="block text-[13px] text-canvas/75">Order {order.orderId}</span>
          </span>
          <span className="shrink-0 rounded-full bg-canvas text-espresso px-4 h-9 inline-flex items-center font-medium">{action ?? 'View order'}</span>
        </Link>
        {more > 0 && (
          <Link href="/orders" prefetch={false} className="shrink-0 min-h-[44px] inline-flex items-center underline underline-offset-2">
            +{more} more
          </Link>
        )}
      </div>
    </aside>
  )
}
