'use client'

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { useAuth } from '@/lib/auth/AuthContext'
import { cartLineKey, type CartItem } from '@/types/cart'
import type { Product, PublicSellUnit } from '@/types/product'
import { onlineUnits, productAvailability } from '@/lib/productView'

const STORAGE_KEY = 'sbh_cart_v1'
/** Whose bag this browser last held, and when it was last changed here. */
const OWNER_KEY = 'sbh_cart_owner_v1'
const MAX_QTY_PER_ITEM = 99
const CART_SYNC_DEBOUNCE_MS = 800

function readOwner(): { uid: string | null; at: number } {
  try {
    const o = JSON.parse(localStorage.getItem(OWNER_KEY) ?? 'null')
    if (o && typeof o.at === 'number') return { uid: typeof o.uid === 'string' ? o.uid : null, at: o.at }
  } catch {}
  return { uid: null, at: 0 }
}
function saveOwner(uid: string | null, at: number) {
  try {
    localStorage.setItem(OWNER_KEY, JSON.stringify({ uid, at }))
  } catch {}
}

function mergeCartItems(local: CartItem[], remote: CartItem[]): CartItem[] {
  const merged = [...local]
  for (const remoteItem of remote) {
    const existing = merged.find((item) => cartLineKey(item) === cartLineKey(remoteItem))
    if (existing) {
      // The larger one, never the sum: both are usually the same bag.
      existing.qty = Math.max(existing.qty, remoteItem.qty)
    } else {
      merged.push(remoteItem)
    }
  }
  return merged
}

interface CartContextValue {
  items: CartItem[]
  itemCount: number
  subtotal: number
  isDrawerOpen: boolean
  /** Opens the cart drawer unless `openDrawer: false` (the +/- steppers on
   *  product cards, where the sticky cart bar shows the change instead). */
  addItem: (product: Product, qty?: number, unit?: PublicSellUnit, opts?: { openDrawer?: boolean }) => void
  /** Quantity of this product (and size) already in the cart. */
  qtyOf: (productId: string, sellUnitId?: string) => number
  /** lineKey = cartLineKey(item): one line per product and size */
  removeItem: (lineKey: string) => void
  setQty: (lineKey: string, qty: number) => void
  clear: () => void
  openDrawer: () => void
  closeDrawer: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

function isCartItemArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

/** Keeps well-formed, priced lines only: carts saved while "Ask for price"
 *  existed may hold unpriced lines, which can no longer be ordered. */
function readCartItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (item): item is CartItem =>
      !!item &&
      typeof item.productId === 'string' &&
      typeof item.name === 'string' &&
      typeof item.imageUrl === 'string' &&
      typeof item.unitPrice === 'number' &&
      item.unitPrice > 0 &&
      typeof item.qty === 'number' &&
      item.qty >= 1
  )
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  // Cart starts empty on the server and every first client render (avoids a
  // hydration mismatch), then loads from localStorage right after mount.
  // Both effects below run on that same initial mount, in declaration
  // order — this ref stops the save effect's first run (which still
  // closes over the pre-load empty `items`) from clobbering what the load
  // effect just read, before the load's setItems has re-rendered.
  const isInitialMount = useRef(true)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        setItems(readCartItems(JSON.parse(raw)))
      }
    } catch {
      // Corrupted storage or storage unavailable (private browsing, etc.) —
      // just start with an empty cart.
    }
  }, [])

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false
      return
    }
    try {
      const text = JSON.stringify(items)
      // Already saved: this change came from another tab.
      if (localStorage.getItem(STORAGE_KEY) !== text) localStorage.setItem(STORAGE_KEY, text)
    } catch {
      // Storage full/unavailable — the cart still works for this session,
      // it just won't survive a refresh.
    }
  }, [items])

  // The shop open in two tabs is one bag: ordering in one empties the other.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return
      try {
        // What is saved now, not e.newValue: an older event must not win.
        setItems(readCartItems(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')))
      } catch {}
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Signed-in cart sync. Two parts:
  // 1. On sign-in, a guest's bag is joined with the one saved in carts/{uid}.
  //    On later page loads it is already this customer's bag: the newer of
  //    the two is used as it is (joining again would bring back removed items).
  // 2. While signed in, debounce-write local changes back to Firestore.
  // Signing out does NOT clear the local cart — it just stops syncing, so
  // browsing continues to work as a guest cart, same as before login.
  const { user, loading } = useAuth()
  const mergedForUid = useRef<string | null>(null)

  useEffect(() => {
    if (!user) {
      mergedForUid.current = null
      return
    }
    if (mergedForUid.current === user.uid) return
    let cancelled = false
    ;(async () => {
      try {
        const snap = await getDoc(doc(db, 'carts', user.uid))
        const remoteItems = snap.exists() && isCartItemArray(snap.data().items) ? readCartItems(snap.data().items) : []
        if (cancelled) return
        mergedForUid.current = user.uid
        const remoteAt = Number(snap.data()?.updatedAt) || 0
        const mine = readOwner()
        if (mine.uid !== user.uid) setItems((prev) => mergeCartItems(prev, remoteItems))
        else if (remoteAt > mine.at) setItems(remoteItems)
        else setItems((prev) => [...prev]) // newer here: saved by the effect below
        saveOwner(user.uid, Math.max(remoteAt, mine.at))
      } catch {
        // Offline or a transient read failure — keep whatever's local;
        // the write effect below will still try to sync it once online.
        mergedForUid.current = user.uid
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  useEffect(() => {
    if (!user || mergedForUid.current !== user.uid) return
    const timer = setTimeout(() => {
      setDoc(doc(db, 'carts', user.uid), { items, updatedAt: Date.now() }).catch(() => {
        // Offline or a transient write failure — local state (and
        // localStorage) is still correct, this just means the next
        // successful sign-in on another device won't see this change
        // until a later write succeeds.
      })
    }, CART_SYNC_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [items, user])

  /** A change made by the customer in this browser. While the sign-in is still
   *  being restored, the bag belongs to whoever it belonged to before. */
  const change = (next: CartItem[] | ((prev: CartItem[]) => CartItem[])) => {
    saveOwner(user ? user.uid : loading ? readOwner().uid : null, Date.now())
    setItems(next)
  }

  const addItem = (product: Product, qty = 1, chosen?: PublicSellUnit, opts?: { openDrawer?: boolean }) => {
    if (!productAvailability(product).sellable) return
    const units = onlineUnits(product)
    const unit = (chosen && units.find((u) => u.id === chosen.id)) ?? units[0]
    if (!unit) return
    // Products with a single size keep the exact cart shape they always had.
    const sized = units.length > 1 ? { sellUnitId: unit.id, sellUnitLabel: unit.label } : {}
    const key = cartLineKey({ productId: product.id, ...sized })
    change((prev) => {
      const existing = prev.find((item) => cartLineKey(item) === key)
      if (existing) {
        return prev.map((item) =>
          cartLineKey(item) === key ? { ...item, qty: Math.min(MAX_QTY_PER_ITEM, item.qty + qty) } : item
        )
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          ...(product.chilled ? { chilled: true } : {}),
          imageUrl: product.imageUrl,
          unitPrice: unit.priceSen / 100,
          qty: Math.min(MAX_QTY_PER_ITEM, qty),
          ...sized,
        },
      ]
    })
    if (opts?.openDrawer !== false) setIsDrawerOpen(true)
  }

  const qtyOf = (productId: string, sellUnitId?: string) =>
    items.filter((i) => i.productId === productId && (sellUnitId === undefined || (i.sellUnitId ?? '') === sellUnitId)).reduce((n, i) => n + i.qty, 0)

  const removeItem = (lineKey: string) => {
    change((prev) => prev.filter((item) => cartLineKey(item) !== lineKey))
  }

  const setQty = (lineKey: string, qty: number) => {
    if (qty <= 0) {
      removeItem(lineKey)
      return
    }
    change((prev) =>
      prev.map((item) => (cartLineKey(item) === lineKey ? { ...item, qty: Math.min(MAX_QTY_PER_ITEM, qty) } : item))
    )
  }

  const clear = () => change([])
  const openDrawer = () => setIsDrawerOpen(true)
  const closeDrawer = () => setIsDrawerOpen(false)

  const { itemCount, subtotal } = useMemo(() => {
    let itemCount = 0
    let subtotalSen = 0
    for (const item of items) {
      itemCount += item.qty
      subtotalSen += Math.round(item.unitPrice * 100) * item.qty
    }
    return { itemCount, subtotal: subtotalSen / 100 }
  }, [items])

  const value: CartContextValue = {
    items,
    itemCount,
    subtotal,
    isDrawerOpen,
    addItem,
    qtyOf,
    removeItem,
    setQty,
    clear,
    openDrawer,
    closeDrawer,
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within a CartProvider')
  return ctx
}
