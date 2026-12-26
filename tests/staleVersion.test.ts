import assert from 'node:assert/strict'
import test from 'node:test'
import {devRetryUrl, retryImport, shouldLoadNewVersion} from '../src/utils/staleVersion'

const memory = () => { const m = new Map<string, string>(); return () => ({getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }}) }
const gone = Error('Failed to fetch dynamically imported module: https://site.test/assets/Consoles-abc.js')

test('a tab left open across a release loads the new version once, not in a loop', () => {
  const store = memory()
  assert.equal(shouldLoadNewVersion(gone, true, store, 1e12), true)
  assert.equal(shouldLoadNewVersion(gone, true, store, 1e12 + 5000), false)
  assert.equal(shouldLoadNewVersion(gone, true, store, 1e12 + 61000), true)
})
test('Safari and Firefox wordings count; ordinary errors, no network and blocked storage do not', () => {
  for (const text of ['Importing a module script failed.', 'error loading dynamically imported module: /assets/a.js', 'Unable to preload CSS for /assets/a.css'])
    assert.equal(shouldLoadNewVersion(Error(text), true, memory()), true, text)
  assert.equal(shouldLoadNewVersion(TypeError('x is undefined'), true, memory()), false)
  assert.equal(shouldLoadNewVersion(gone, false, memory()), false)
  assert.equal(shouldLoadNewVersion(gone, true, () => { throw Error('denied') }), false)
})
test('retryImport retries transient module fetch failures and uses retryLoad for cache busting', async () => {
  const attempts: number[] = []
  const mod = await retryImport(
    async () => {
      attempts.push(0)
      throw gone
    },
    {
      retries: 2,
      delayMs: 0,
      retryLoad: async attempt => {
        attempts.push(attempt)
        if (attempt < 2) throw gone
        return { ok: true }
      },
    },
  )
  assert.deepEqual(mod, { ok: true })
  assert.deepEqual(attempts, [0, 1, 2])
})
test('retryImport does not retry ordinary runtime errors', async () => {
  let calls = 0
  await assert.rejects(
    retryImport(
      async () => {
        calls += 1
        throw TypeError('bad state')
      },
      { retries: 2, delayMs: 0 },
    ),
    /bad state/,
  )
  assert.equal(calls, 1)
})
test('devRetryUrl appends retry query param cleanly', () => {
  assert.equal(devRetryUrl('/src/components/ExperiencesAndCatalog.tsx', 1), '/src/components/ExperiencesAndCatalog.tsx?retry=1')
  assert.equal(devRetryUrl('/src/components/ExperiencesAndCatalog.tsx?v=2', 2), '/src/components/ExperiencesAndCatalog.tsx?v=2&retry=2')
})
