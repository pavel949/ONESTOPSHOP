import assert from 'node:assert/strict'
import test from 'node:test'
import {shouldLoadNewVersion} from '../src/utils/staleVersion'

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
