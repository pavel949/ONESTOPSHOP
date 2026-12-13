// Local load and recovery rehearsal. Requires a fresh, disposable Firestore emulator.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { shortStayMatch } from '../src/domain/shortStaySearch.ts';
import { createDirectOrder, retryDirectWrite } from '../server/directOrder.ts';
import { updateIncident } from './readinessIncident.mjs';

assert(!existsSync('.env'), 'Run from a secret-free workspace without .env');
const projectId = 'demo-peak124';
const host = process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host ?? '', /^127\.0\.0\.1:\d+$/);
assert.equal(process.env.GCLOUD_PROJECT, projectId);
const app = initializeApp({ projectId });
const db = getFirestore(app);
const metrics = {};
const start = new Date(Date.now() + 100 * 86400000).toISOString().slice(0, 10);
const end = new Date(Date.parse(start) + 3 * 86400000)
  .toISOString()
  .slice(0, 10);
const times = (arr) => {
  const sorted = [...arr].sort((a, b) => a - b);
  return Object.fromEntries(
    [50, 95, 99, 100].map((n) => [
      'p' + n,
      Number(sorted[Math.ceil((n * arr.length) / 100) - 1].toFixed(2)),
    ]),
  );
};
const unit = {
  name: 'Suite',
  unitId: 'suite',
  pricePerNight: 100,
  availableCount: 1,
  bedrooms: 2,
  maxGuests: 4,
  unitAmenities: ['pool'],
};
const property = {
  title: 'QA suite',
  destinationId: 'phuket',
  ownerId: 'qa_owner',
  approvalStatus: 'approved',
  dealModes: ['rent_short'],
  legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-01-01' },
  unitSummaries: [unit],
  rateCard: { bahtRates: [{ nightly: 3500.25, unitId: 'suite' }] },
};
function search() {
  const catalog = Array.from({ length: 500 }, (_, i) => ({
    ...property,
    id: 'prop' + i,
    unitSummaries: [
      {
        ...unit,
        availableCount: i % 5 === 0 ? 0 : 1,
        maxGuests: i % 2 === 0 ? 4 : 2,
      },
    ],
  }));
  const booked = catalog
    .filter((_, i) => i % 10 === 2)
    .map((p) => ({
      stayId: p.id,
      unitId: 'suite',
      durationMonths: 3,
      durationUnit: 'days',
      status: 'active',
      checkInDate: start,
    }));
  const latencies = [];
  for (let i = 0; i < 60; i++) {
    const now = performance.now();
    const guests = [2, 4, 5][i % 3];
    const hits = catalog
      .map((p) => shortStayMatch(p, start, end, guests, 2, true, booked))
      .filter(Boolean);
    latencies.push(performance.now() - now);
    assert.equal(hits.length, [350, 150, 0][i % 3]);
    assert(hits.every((q) => q.unitId === 'suite' && q.totalThb === 10500.75));
  }
  metrics.search = {
    properties: catalog.length,
    occupied: booked.length,
    queries: latencies.length,
    ms: times(latencies),
  };
}
async function race(capacity) {
  const listingId = 'qa_' + capacity;
  const room = { ...unit, availableCount: capacity };
  const p = { ...property, id: listingId, unitSummaries: [room] };
  const ref = db.doc('properties/' + listingId);
  await Promise.all([
    ref.create(p),
    ref.collection('unitTypes').doc('suite').create(room),
    db
      .doc('paymentPolicies/properties/items/' + listingId)
      .create({ ownerId: p.ownerId, recipient: 'supplier' }),
  ]);
  const quote = shortStayMatch(p, start, end, 4, 2, true, []);
  const common = {
    source: 'properties',
    listingId,
    unitId: 'suite',
    date: start,
    quantity: 3,
    durationUnit: 'days',
    amountUsd: quote.totalUsd,
    guestsCount: 4,
  };
  const place = (i, patch = {}) =>
    createDirectOrder(
      db,
      'guest' + i,
      { ...common, requestId: listingId + '_' + i, ...patch },
      7,
    );
  await assert.rejects(
    place(100, { quantity: 181 }),
    /Invalid price or quantity/,
  );
  await assert.rejects(place(101, { amountUsd: 1 }), /Rental price changed/);
  await assert.rejects(place(102, { guestsCount: 5 }), /Too many guests/);
  await ref.update({ approvalStatus: 'pending' });
  await assert.rejects(place(103), /Service unavailable/);
  await ref.update({ approvalStatus: 'approved' });
  const outcomes = await Promise.all(
    Array.from({ length: 8 }, async (_, i) => {
      const at = performance.now();
      let attempts = 0;
      try {
        const r = await retryDirectWrite(() => {
          attempts++;
          return place(i);
        });
        return { i, attempts, ms: performance.now() - at, id: r.id };
      } catch (e) {
        if (e.message !== 'Dates unavailable') throw e;
        return { i, attempts, ms: performance.now() - at };
      }
    }),
  );
  const winners = outcomes.filter((r) => r.id);
  assert.equal(winners.length, capacity);
  const winner = winners[0];
  const repeat = await place(winner.i);
  assert.equal(repeat.id, winner.id);
  assert.equal(repeat.duplicate, true);
  for (const r of winners) {
    const [order, booking, audit] = await db.getAll(
      db.doc('directOrders/' + r.id),
      db.doc('bookings/' + r.id),
      db.doc('auditLog/create_' + r.id),
    );
    assert(order.exists && booking.exists && audit.exists);
    assert.equal(booking.get('rentalTerms.quotedThb'), quote.totalThb);
    assert.equal(booking.get('status'), 'pending');
    const locks = await db
      .collection('inventoryLocks')
      .where('bookingId', '==', r.id)
      .get();
    assert.equal(locks.size, 3);
  }
  metrics['capacity' + capacity] = {
    requests: 8,
    accepted: winners.length,
    conflicts: 8 - winners.length,
    retries: outcomes.reduce((n, r) => n + r.attempts - 1, 0),
    ms: times(outcomes.map((r) => r.ms)),
    idempotent: true,
  };
}
async function rehearse() {
  const port = '17324',
    base = 'http://127.0.0.1:' + port;
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'production',
    PORT: port,
    FIRESTORE_EMULATOR_HOST: host,
    LEDGER_PROJECT_ID: projectId,
    GCLOUD_PROJECT: projectId,
    PAYMENT_SIGNING_SECRET: randomUUID(),
  };
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const flag = db.doc('appMeta/ledger');
  const check = async () => {
    const res = await fetch(base + '/readyz', {
      signal: AbortSignal.timeout(3000),
    });
    return res.status;
  };
  const probe = () => {
    try {
      const result = JSON.parse(
        execFileSync(
          process.execPath,
          ['scripts/checkReadiness.mjs', '--url', base],
          { encoding: 'utf8' },
        ),
      );
      return result.ok;
    } catch (e) {
      assert.equal(e.status, 1);
      const report = JSON.parse(e.stdout.toString());
      assert(report.checks.some((c) => c.status === 503));
      return false;
    }
  };
  let issue;
  const sink = async (_url, options) => {
    const body = options.body ? JSON.parse(options.body) : {};
    if (options.method === 'POST')
      issue = {
        number: 1,
        user: { login: 'github-actions[bot]' },
        state: 'open',
        ...body,
      };
    if (options.method === 'PATCH') Object.assign(issue, body);
    return Response.json(
      options.method === 'GET' ? (issue ? [issue] : []) : issue,
    );
  };
  const notify = (state) =>
    updateIncident(state, 'qa/local', 'local-only', sink);
  try {
    for (let i = 0; i < 80; i++) {
      assert.equal(server.exitCode, null);
      if ((await check().catch(() => 0)) === 200) break;
      await wait(250);
    }
    assert.equal((await flag.get()).get('serverEnforced'), true);
    assert(probe());
    await flag.update({ serverEnforced: false });
    await wait(5300);
    assert(!probe());
    assert(!probe());
    const blocked = await fetch(base + '/api/ledger/confirm-transfer', {
      method: 'POST',
    });
    assert.equal(blocked.status, 503);
    assert.equal(await notify('down'), 'opened');
    assert.equal(await notify('down'), 'already_open');
    await flag.update({ serverEnforced: true });
    await wait(5300);
    assert(probe());
    assert.equal(await notify('up'), 'restored');
    metrics.incident = {
      ledgerDownChecks: 2,
      transferStatus: blocked.status,
      readyRecovered: true,
      localSink: 'open → deduplicated → restored',
    };
  } finally {
    server.kill();
  }
}
try {
  assert.equal(
    (await db.listCollections()).length,
    0,
    'Use a fresh demo-peak124 emulator',
  );
  metrics.chunks = readdirSync('dist/assets')
    .filter((f) => f.endsWith('.js'))
    .map((f) => {
      const data = readFileSync('dist/assets/' + f);
      return { file: f, bytes: data.length, gzip: gzipSync(data).length };
    })
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 3);
  search();
  await race(1);
  await race(3);
  for (const [name, count] of Object.entries({
    inventoryLocks: 12,
    directOrders: 4,
    bookings: 4,
    auditLog: 4,
    invoices: 0,
  })) {
    assert.equal((await db.collection(name).get()).size, count, name);
  }
  await rehearse();
} finally {
  console.log(JSON.stringify(metrics, null, 2));
  await deleteApp(app);
}
