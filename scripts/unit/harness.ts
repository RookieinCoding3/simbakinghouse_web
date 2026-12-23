let passed = 0
let failed = 0
// Async tests run one after another, in the order they were declared.
let queue: Promise<void> = Promise.resolve()

function report(name: string, e?: unknown) {
  if (e === undefined) {
    console.log(`PASS  ${name}`)
    passed++
  } else {
    console.log(`FAIL  ${name}`)
    console.log(`      ${String((e as Error)?.message || e).split('\n')[0]}`)
    failed++
  }
}

export function test(name: string, run: () => void | Promise<void>) {
  queue = queue.then(async () => {
    try {
      await run()
      report(name)
    } catch (e) {
      report(name, e ?? 'failed')
    }
  })
}

export function eq<T>(actual: T, expected: T, msg = '') {
  const a = JSON.stringify(actual)
  const b = JSON.stringify(expected)
  if (a !== b) throw new Error(`${msg} expected ${b}, got ${a}`)
}

export function ok(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg)
}

export function done() {
  queue.then(() => {
    console.log(`\n${passed} passed, ${failed} failed`)
    process.exit(failed > 0 ? 1 : 0)
  })
}
