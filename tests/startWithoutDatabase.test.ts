import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer, type AddressInfo, type Socket} from 'node:net'
import {test} from 'node:test'
import {setTimeout as pause} from 'node:timers/promises'

// On 24 December 2026 the daily Firestore quota ran out and a release never opened its port.
test('the site opens while the database does not answer, and payments stay closed', {timeout: 60_000}, async () => {
  const sockets = new Set<Socket>(), silent = createServer(s => { sockets.add(s); s.on('error', () => {}) }).listen(0, '127.0.0.1')
  await once(silent, 'listening')
  const spare = createServer().listen(0, '127.0.0.1'); await once(spare, 'listening')
  const port = (spare.address() as AddressInfo).port
  spare.close(); await once(spare, 'close')
  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {stdio: 'ignore', env: {PATH: process.env.PATH, NODE_ENV: 'production', PORT: String(port),
    PAYMENT_SIGNING_SECRET: 'x'.repeat(40), GCLOUD_PROJECT: 'demo-onestop', FIRESTORE_EMULATOR_HOST: '127.0.0.1:' + (silent.address() as AddressInfo).port}})
  try {
    const url = 'http://127.0.0.1:' + port, end = Date.now() + 40_000
    let open = false
    while (!open && Date.now() < end && child.exitCode === null) {
      open = await fetch(url + '/healthz', {signal: AbortSignal.timeout(2000)}).then(r => r.ok, () => false)
      if (!open) await pause(200)
    }
    assert.ok(open, 'the server listens')
    assert.ok(sockets.size > 0, 'it did try to reach the database')
    assert.equal((await fetch(url + '/readyz', {signal: AbortSignal.timeout(5000)})).status, 503)
    assert.equal((await fetch(url + '/api/payments/x', {method: 'POST', signal: AbortSignal.timeout(5000)})).status, 503)
  } finally {
    child.kill('SIGKILL'); sockets.forEach(s => s.destroy()); silent.close()
  }
})
