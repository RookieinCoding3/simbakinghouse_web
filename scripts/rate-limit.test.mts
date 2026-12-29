// Order rate-limit counters against the Firestore emulator (no server):
// recording attempts, and refunding one when the order then couldn't be
// written. Run inside scripts/test-env.sh (refuses to run otherwise).
import { checkAndRecordOrderAttempt, refundOrderAttempt, RateLimitExceeded } from '../lib/orderRateLimit'
import { getAdminDb } from '../lib/firebase/admin'
import { takeOrderNumber } from '../lib/server/orderNumber'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith('demo-')) {
  throw new Error('Refusing to run outside the emulator')
}

// Started by the last check below, as one of several servers.
if (process.argv[2] === 'numbers') {
  const got = await Promise.allSettled(Array.from({ length: 25 }, () => takeOrderNumber()))
  console.log(JSON.stringify(got.map((g) => (g.status === 'fulfilled' ? g.value : (g.reason as Error).constructor.name))))
  process.exit(0)
}

let passed = 0
let failed = 0
async function check(name: string, run: () => Promise<void>) {
  try {
    await run()
    console.log(`PASS  ${name}`)
    passed++
  } catch (e) {
    console.log(`FAIL  ${name}`)
    console.log(`      ${String((e as Error).message).slice(0, 600)}`)
    failed++
  }
}
function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg)
}

const db = getAdminDb()
const counts = async (phone: string, ipHash: string) => {
  const [p, i] = await Promise.all([
    db.collection('rateLimits').doc(`phone_${phone}`).get(),
    db.collection('rateLimits').doc(`ip_${ipHash}`).get(),
  ])
  return { phoneHour: p.data()?.hour?.count, phoneDay: p.data()?.day?.count, ipHour: i.data()?.hour?.count, ipDay: i.data()?.day?.count }
}

await check('refunding one attempt gives back exactly one slot on every counter it used', async () => {
  const a = { phone: '60111000001', ipHash: 'refund-ip-1' }
  await checkAndRecordOrderAttempt(a)
  await checkAndRecordOrderAttempt(a)
  const receipt = await checkAndRecordOrderAttempt(a)
  const before = await counts(a.phone, a.ipHash)
  await refundOrderAttempt(receipt)
  const after = await counts(a.phone, a.ipHash)
  assert(before.phoneHour === 3 && after.phoneHour === 2 && after.phoneDay === 2, JSON.stringify({ before, after }))
  assert(after.ipHour === before.ipHour! - 1 && after.ipDay === before.ipDay! - 1, JSON.stringify({ before, after }))
})

await check('after a refund the customer can order again (the slot really is free)', async () => {
  const a = { phone: '60111000001', ipHash: 'refund-ip-1' }
  await checkAndRecordOrderAttempt(a) // back to 3
  let blocked = false
  try {
    await checkAndRecordOrderAttempt(a)
  } catch (e) {
    blocked = e instanceof RateLimitExceeded
  }
  assert(blocked, '4th attempt was not blocked')
})

await check('a refund for a window that has since rolled over changes nothing; counts never go below 0', async () => {
  const a = { phone: '60111000002', ipHash: 'refund-ip-2' }
  const receipt = await checkAndRecordOrderAttempt(a)
  const stale = { ...receipt, starts: { ...receipt.starts, phoneHour: receipt.starts.phoneHour - 3_600_000 } }
  await refundOrderAttempt(stale)
  let c = await counts(a.phone, a.ipHash)
  assert(c.phoneHour === 1 && c.phoneDay === 0, `stale hour refunded or day not: ${JSON.stringify(c)}`)
  await refundOrderAttempt(receipt)
  await refundOrderAttempt(receipt)
  c = await counts(a.phone, a.ipHash)
  assert(c.phoneHour === 0 && c.phoneDay === 0 && c.ipHour === 0, `went wrong / below 0: ${JSON.stringify(c)}`)
})

await check('30 simultaneous attempts for one phone: exactly 3 recorded, the rest blocked or Busy, never a raw error', async () => {
  const a = { phone: '60111000003', ipHash: 'burst-ip' }
  const outcomes = await Promise.all(
    Array.from({ length: 30 }, () =>
      checkAndRecordOrderAttempt(a).then(
        () => 'recorded',
        (e) => (e instanceof RateLimitExceeded ? 'limited' : e?.constructor?.name === 'Busy' ? 'busy' : `ERROR ${e?.code} ${e?.message}`)
      )
    )
  )
  const tally = outcomes.reduce<Record<string, number>>((m, o) => ({ ...m, [o]: (m[o] ?? 0) + 1 }), {})
  console.log(`      outcomes: ${JSON.stringify(tally)}`)
  assert(tally.recorded === 3, `recorded ${tally.recorded}`)
  assert(outcomes.every((o) => o === 'recorded' || o === 'limited' || o === 'busy'), `raw errors: ${outcomes.filter((o) => o.startsWith('ERROR'))}`)
  const c = await counts(a.phone, a.ipHash)
  assert(c.phoneHour === 3 && c.ipHour === 3, `counters ${JSON.stringify(c)} (double-counted or leaked)`)
})

await check('8 servers giving out order numbers at the same moment: never the same number twice, 60 a minute in all', async () => {
  await db.collection('counters').doc('orders').set({ seq: 100 })
  const me = fileURLToPath(import.meta.url)
  const runs = await Promise.all(Array.from({ length: 8 }, () => promisify(execFile)(process.execPath, ['--import', 'tsx', me, 'numbers'])))
  const all = runs.flatMap((r) => JSON.parse(r.stdout.trim().split('\n').at(-1)!) as (number | string)[])
  const numbers = all.filter((x): x is number => typeof x === 'number').sort((a, b) => a - b)
  assert(all.length === 200 && all.every((x) => typeof x === 'number' || x === 'RateLimitExceeded' || x === 'Busy'), JSON.stringify(all.filter((x) => typeof x === 'string')))
  assert(new Set(numbers).size === numbers.length, 'a number was given twice')
  assert(numbers.length <= 60 && numbers.length >= 25, `${numbers.length} given`)
  console.log(`      ${numbers.length} numbers given, ${all.filter((x) => x === 'Busy').length} busy`)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
