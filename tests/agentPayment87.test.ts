import test from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp, type Transaction } from 'firebase-admin/firestore';
import {
  initLedger,
  ledgerDb,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from '../server/ledger';
import { agentPayment, retryClosedAgentPayment } from '../server/agentPayment';
import { businessReport } from '../server/businessReport';
import { cashCheck } from '../server/cashCheck';
import { hash87 } from '../server/agentBooks';
import { parseStatement } from '../src/domain/statement';
import { recordChannel } from '../server/journey';
const closedTransaction = () =>
  Object.assign(new Error('3 INVALID_ARGUMENT: Transaction is invalid or closed.'), { code: 3 });

test('agent payment restarts only a closed transaction, at most twice', async () => {
  let attempts = 0;
  assert.equal(await retryClosedAgentPayment(async () => {
    if (++attempts === 1) throw closedTransaction();
    return 'fresh transaction';
  }), 'fresh transaction');
  assert.equal(attempts, 2);
  for (const failure of [
    Object.assign(new Error('3 INVALID_ARGUMENT: invalid field'), { code: 3 }),
    Object.assign(new Error('Transaction is invalid or closed.'), { code: 7 }),
    Error('conflict'),
    Error('access'),
  ]) {
    attempts = 0;
    await assert.rejects(retryClosedAgentPayment(async () => {
      attempts++;
      throw failure;
    }), error => error === failure);
    assert.equal(attempts, 1);
  }
  attempts = 0;
  const failure = closedTransaction();
  await assert.rejects(retryClosedAgentPayment(async () => {
    attempts++;
    throw failure;
  }), error => error === failure);
  assert.equal(attempts, 3);
});

test('Agent and operator statements reconcile actual batch withdrawals once, reject wrong/stale amounts and close month', async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/);
  process.env.LEDGER_PROJECT_ID = 'demo-onestop';
  assert.ok(initLedger());
  const db = ledgerDb()!;
  const destination = 'phuket',
    owner = { uid: 'operator87', email: BOOTSTRAPPED_ADMIN_EMAIL };
  await db.doc('admins/' + owner.uid).set({ active: true });
  const at = Timestamp.fromDate(new Date('2026-02-02T10:00:00Z'));
  const batch = db.batch();
  const root = 'businessOperations/phuket/';
  for (let n = 1; n <= 3; n++) {
    const id = 'house' + n,
      reference = 'PROOF' + n;
    const sale = {
      projectId: 'project',
      ownerId: 'seller',
      userId: 'buyer',
      destinationId: destination,
      dealMode: 'buy_new',
      agreedPriceUsd: 10000,
    };
    batch.set(db.doc('deals/' + id), { ...sale, id, stage: 'closed' });
    const commission = {
      dealId: id,
      currency: 'USD',
      commissionUsd: 300,
      agreedPriceUsd: 10000,
      rateBps: 300,
    };
    batch.set(db.doc('saleCommissions/' + id), {
      ...sale,
      ...commission,
      status: 'received',
      reference,
      unitId: null,
      receivedAt: at,
      receivedBy: 'cashier',
    });
    batch.set(db.doc('auditLog/offline_' + hash87(reference)), {
      ...commission,
      action: 'sale_receive',
      by: 'cashier',
      at,
      reference,
    });
    const channel = {
      basis: 'fee',
      amount: 1000,
      partner: n === 3 ? 'tour' : 'agency',
      kind: n === 3 ? 'operator' : 'agent',
      days: 7,
      revision: 1,
      by: owner.uid,
      at,
    };
    batch.set(db.doc(root + 'channels/deals_' + id), channel);
    batch.set(db.doc(root + 'channels/deals_' + id + '/history/1'), channel);
  }
  await batch.commit();
  const body = {
    destination,
    keys: ['deals_house2', 'deals_house1'],
    partner: 'agency',
    kind: 'agent',
    reference: 'BANK87',
    day: '2026-02-05',
    amount: 6000,
    currency: 'USD',
  };
  const run = (v: any) => agentPayment(db, owner, { ...body, ...v });
  await assert.rejects(agentPayment(db, { uid: 'stranger' }, body), /access/);
  for (const v of [
    { amount: 5999 },
    { partner: 'tour' },
    { keys: ['deals_house1', 'deals_house3'] },
    { reference: 'PROOF1' },
    { day: '2026-02-01' },
  ])
    await assert.rejects(run(v), /conflict/);
  const { token: confirm } = await run({});
  await assert.rejects(run({ confirm }), /conflict/);
  await assert.rejects(
    run({ confirm, attest: true, day: '2026-02-06' }),
    /conflict/,
  );
  const repeats = await Promise.all([
    run({ confirm, attest: true }),
    run({ confirm, attest: true }),
  ]);
  assert.equal(repeats.filter((x) => x.duplicate).length, 1);
  await assert.rejects(run({ reference: 'BANK88' }), /conflict/);
  await assert.rejects(
    recordChannel(db, 'manager', {
      ...body,
      source: 'deals',
      id: 'house1',
      basis: 'fee',
      amount: 2000,
      days: 7,
      revision: 1,
      lead: '',
    }),
    /stale/,
  );
  const report = await businessReport(db, destination);
  assert.equal(report.agents?.shares.filter((r) => r.paid).length, 2);
  const month = '2026-02';
  const lines = await parseStatement(
    'reference,date,amount,currency\n' +
      [1, 2, 3].map((n) => 'PROOF' + n + ',2026-02-02,300,USD').join('\n') +
      '\nBANK87,2026-02-05,-60,USD',
    month,
  );
  const check = await cashCheck(db, owner, destination, month, lines);
  assert.ok(check.ready);
  assert.equal(check.period.summary.unpaid, 3000);
  assert.equal(check.period.summary.margin, 81000);
  assert.equal(check.net, 84000);
  await cashCheck(db, owner, destination, month, lines, check.digest);
  const tour = {
    partner: 'tour',
    keys: ['deals_house3'],
    kind: 'operator',
    reference: 'BANK89',
    amount: 3000,
  };
  await assert.rejects(run(tour), /conflict/);
  const later = { ...tour, day: '2026-03-03' };
  const pending = await run(later);
  // Simulate a transport error after the first genuine commit. On replay the
  // stable payment marker and history must return duplicate, not pay again.
  let attempts = 0;
  const interruptedDb = new Proxy(db, {
    get(target, key) {
      if (key === 'runTransaction') {
        return async (fn: (tx: Transaction) => Promise<unknown>) => {
          const result = await target.runTransaction(fn);
          if (++attempts === 1) throw closedTransaction();
          return result;
        };
      }
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const recovered = await agentPayment(interruptedDb, owner, {
    ...body, ...later, confirm: pending.token, attest: true,
  });
  assert.equal(attempts, 2);
  assert.deepEqual(recovered, { recorded: true, duplicate: true });
  const payment = await db.doc(root + 'agentPayments/' + hash87('BANK89')).get();
  assert.equal(payment.get('amount'), 3000);
  assert.deepEqual(payment.get('keys'), ['deals_house3']);
  const reportAfterReplay = await businessReport(db, destination);
  assert.equal(reportAfterReplay.agents?.shares.filter(r => r.key === 'deals_house3' && r.batch === hash87('BANK89')).length, 1);
  await db.doc('auditLog/offline_' + hash87('BANK87')).update({ amount: 6001 });
  assert.ok(!(await cashCheck(db, owner, destination, month, lines)).ready);
});
