'use client'

import Link from 'next/link'
import { useAuth } from '@/lib/auth/AuthContext'
import { useStorefrontSettings } from '@/components/storefront/StorefrontSettings'
import { ASK_LOST_ORDER, waLink } from '@/lib/storefront/ask'
import { longDate } from '@/lib/pickup'
import { orderPath } from '@/lib/orderLinks'
import { orderProgress } from '@/lib/orderProgress'
import { useSavedOrders } from '@/lib/useSavedOrders'

/** The orders placed (or opened) in this browser. No account needed. */
export default function YourOrdersPage() {
  const { orders, failed, reload } = useSavedOrders()
  const { user } = useAuth()
  const { whatsappNumber } = useStorefrontSettings()
  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-8 pb-16 min-h-[60vh]">
      <h1 className="font-heading text-espresso text-4xl">Your orders</h1>
      <p className="text-[14px] text-stone mt-1">Orders placed on this phone or computer.</p>

      <div className="mt-6 space-y-4">
        {orders === null && <div className="h-24 rounded-2xl bg-sand/60 animate-pulse" aria-busy="true" />}
        {failed && (
          <div role="alert" className="text-[14px] text-espresso">
            Some orders couldn&apos;t load. Check your connection.{' '}
            <button type="button" onClick={reload} className="underline underline-offset-2 min-h-[44px]">
              Try again
            </button>
          </div>
        )}
        {orders?.length === 0 && !failed && (
          <div className="space-y-4" data-testid="no-saved-orders">
            <p className="text-[15px] text-espresso">No orders here yet.</p>
            <Link href="/products" className="inline-flex items-center min-h-[48px] rounded-full bg-espresso text-canvas px-6 text-[15px] font-medium">
              Go to the shop
            </Link>
          </div>
        )}
        {!!orders?.length && (
          <ul className="space-y-3">
            {orders.map((o) => {
              const { label, action } = orderProgress(o)
              return (
                <li key={o.orderId}>
                  <Link href={orderPath(o.orderId, o.token)} prefetch={false} className="block rounded-2xl border border-hairline bg-white p-4" data-testid="saved-order">
                    <span className="flex items-center justify-between gap-3">
                      <span className="text-[16px] font-medium text-espresso">{label}</span>
                      {action && <span className="shrink-0 rounded-full bg-espresso text-canvas px-4 h-9 inline-flex items-center text-[14px] font-medium">{action}</span>}
                    </span>
                    <span className="block text-[14px] text-stone mt-1">
                      {o.orderId} · {longDate(o.createdAt.slice(0, 10))} · {o.awaitingTotal ? 'Total being confirmed' : `RM ${o.total.toFixed(2)}`}
                    </span>
                    <span className="block text-[14px] text-stone">Pickup {o.pickup.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="mt-10 text-[14px] text-stone space-y-2">
        {user && (
          <p>
            <Link href="/account" className="underline underline-offset-2 text-espresso">
              See every order on your account
            </Link>
          </p>
        )}
        <p>
          Can&apos;t find an order? Open the link in our WhatsApp message, or{' '}
          <a href={waLink(whatsappNumber, ASK_LOST_ORDER)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 text-espresso">
            ask us on WhatsApp
          </a>
          .
        </p>
      </div>
    </main>
  )
}
