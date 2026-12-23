// One-time: save a web address (slug) on every product that has none, so
// product URLs never change when a product is renamed later. Same rules as
// the site (lib/storefront/slug.ts assignSlugs), so the saved addresses are
// exactly the ones already live. Only adds `slug`; never changes one.
//
//   npx tsx scripts/backfill-slugs.ts            dry run: prints the plan
//   npx tsx scripts/backfill-slugs.ts --write    saves missing slugs
//
// Uses Application Default Credentials for the project in
// FIREBASE_PROJECT (default: sim-baking-house-test). For production:
//   gcloud auth application-default login
//   FIREBASE_PROJECT=sim-baking-house npx tsx scripts/backfill-slugs.ts --write
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { assignSlugs, isValidSlug } from '../lib/storefront/slug'

async function main() {
  const projectId = process.env.FIREBASE_PROJECT || 'sim-baking-house-test'
  const write = process.argv.includes('--write')
  initializeApp({ credential: applicationDefault(), projectId })
  const db = getFirestore()
  const snap = await db.collection('products').get()
  const products = snap.docs.map((d) => ({ id: d.id, name: String(d.get('name') ?? ''), slug: d.get('slug') as string | undefined }))
  const slugs = assignSlugs(products)
  const missing = products.filter((p) => !isValidSlug(p.slug))
  console.log(`${projectId}: ${products.length} products, ${missing.length} without a slug`)
  for (const p of missing) console.log(`  ${p.id}  ${p.name}  ->  /products/${slugs.get(p.id)}`)
  if (!write) return console.log('\nDry run. Add --write to save.')
  for (let i = 0; i < missing.length; i += 400) {
    const batch = db.batch()
    for (const p of missing.slice(i, i + 400)) batch.update(db.collection('products').doc(p.id), { slug: slugs.get(p.id) })
    await batch.commit()
  }
  console.log(`Saved ${missing.length} slugs.`)
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
