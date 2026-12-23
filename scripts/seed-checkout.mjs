// Seeds the checkout-flow suite BEFORE the test build (the home and shop
// pages are ISR). Emulators only (scripts/test-env.sh), never production.
import { getStorage } from 'firebase-admin/storage'
import { getApps } from 'firebase-admin/app'
import { db, resetEmulators } from './lib/emu.mjs'
import { tinyPng } from './lib/png.mjs'

await resetEmulators()
const d = db()
const unit = (id, label, priceSen, channel = 'both') => ({ id, label, factorMilli: 1000, priceSen, channel })

await d.collection('products').doc('co-flour').set({ name: 'Bread flour 1kg', category: 'Flour', price: 6.5, inStock: true, isBestSeller: true, featured: true, sortOrder: 1, imageUrl: '/images/placeholder-product.jpg', description: 'High protein.' })
await d.collection('products').doc('co-butter').set({ name: 'Butter block', category: 'Dairy', price: 12.9, inStock: true, imageUrl: '/images/placeholder-product.jpg', description: 'Salted.' })
await d.collection('products').doc('co-sizes').set({ name: 'Cocoa powder', category: 'Baking', inStock: true, imageUrl: '/images/placeholder-product.jpg', description: '', sellUnits: [unit('g250', '250 g', 590), unit('g500', '500 g', 1090), unit('ask', '1 kg', null)] })
await d.collection('products').doc('co-unpriced').set({ name: 'Mystery unpriced item', category: 'Flour', inStock: true, description: '' })
await d.collection('products').doc('co-gone').set({ name: 'Discontinued sprinkles', category: 'Decor', price: 3, inStock: false, description: '' })

// The DuitNow QR Sim uploaded (private path, like the real settings).
const bucket = getStorage(getApps()[0]).bucket(`${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.appspot.com`)
await bucket.file('private/duitnow-test.png').save(tinyPng(), { contentType: 'image/png', resumable: false })
await d.collection('settings').doc('shop').set({
  shopOpensAt: '6:30 AM',
  shopClosesAt: '1:00 PM',
  openingHours: 'Daily: 6:30 AM - 1:00 PM',
  whatsappNumber: '60123456789',
  duitNowQrPath: 'private/duitnow-test.png',
})
console.log('[seed-checkout] done')
