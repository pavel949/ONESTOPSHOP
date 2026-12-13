import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { initLedger, ledgerDb } from '../server/ledger';
import { businessCommand } from '../server/businessTasks';
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
process.env.LEDGER_PROJECT_ID = 'demo-ops81';
assert.ok(initLedger());
const db = ledgerDb()!;
const call = (
  uid: string,
  action: string,
  args: Record<string, unknown> = {},
) =>
  businessCommand(
    db,
    { uid, email: uid + '@example.test' },
    { destination: 'phuket', action, ...args },
  ) as Promise<any>;
const active = {
  active: true,
  destinationId: 'phuket',
  role: 'operator',
  expiresAt: Timestamp.fromMillis(Date.now() + 3600000),
};
before(async () => {
  await db.doc('admins/admin').set({ active: true });
  for (const uid of ['alice', 'bob'])
    await db
      .doc('businessStaff/' + uid)
      .set({ ...active, email: uid + '@example.test' });
  for (const source of ['bookings', 'serviceTickets', 'directOrders'])
    await db
      .doc(source + '/src')
      .set({
        status: 'active',
        clientEmail: 'Private',
        ...(source === 'directOrders'
          ? { source: 'mobility', listingId: 'scooter', supplierId: 'supplier' }
          : { destinationId: 'phuket' }),
      });
  await db
    .doc('catalogOfferings/scooter')
    .set({ ownerId: 'supplier', destinationId: 'phuket' });
});
after(() => db.terminate());
const info = {
  title: 'Подготовить',
  due: '2040-01-02T10:00:00.000Z',
  assignedTo: 'alice',
  source: 'bookings',
  sourceId: 'src',
  requestId: 'example',
};
test('Authenticated assignments, isolation, replay, work and managerial acceptance', async () => {
  await assert.rejects(call('alice', 'create', info));
  await assert.rejects(
    call('admin', 'create', { ...info, destination: 'wrong' }),
  );
  await assert.rejects(
    call('admin', 'create', { ...info, sourceId: 'missing' }),
  );
  const { id } = await call('admin', 'create', info);
  assert.ok((await call('admin', 'create', info)).duplicate);
  await assert.rejects(call('admin', 'create', { ...info, title: 'Another' }));
  assert.equal((await call('bob', 'list')).rows.length, 0);
  const assigned = await call('alice', 'list');
  assert.equal(assigned.rows.length, 1);
  assert.ok(!JSON.stringify(assigned).includes('Private'));
  const run = (uid: string, revision: number, status: string, note = '') =>
    call(uid, 'transition', { id, status, revision, note });
  await assert.rejects(run('bob', 1, 'working'));
  await assert.rejects(run('alice', 1, 'done'));
  const attempts = await Promise.allSettled([
    run('alice', 1, 'working'),
    run('alice', 1, 'working'),
  ]);
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1);
  await assert.rejects(run('alice', 2, 'blocked'));
  await run('alice', 2, 'blocked', 'Нужен ключ');
  await run('alice', 3, 'working');
  await run('alice', 4, 'submitted', 'Готово');
  await assert.rejects(run('alice', 5, 'done'));
  await run('admin', 5, 'done');
  const history = await call('admin', 'history', { id });
  assert.equal(history.events.length, 6);
  assert.equal(history.events[0].actor, 'admin');
  await assert.rejects(call('alice', 'history', { id }));
  assert.equal((await db.doc('bookings/src').get()).get('status'), 'active');
});
test('Service order reassignment, expiry, revocation and cancellation', async () => {
  const { id } = await call('admin', 'create', {
    ...info,
    source: 'serviceTickets',
    requestId: 'svc',
  });
  await call('admin', 'change', {
    id,
    revision: 1,
    assignedTo: 'bob',
    due: info.due,
  });
  const begin = () =>
    call('bob', 'transition', { id, status: 'working', revision: 2 });
  await assert.rejects(
    call('alice', 'transition', { id, status: 'working', revision: 2 }),
  );
  const grant = db.doc('businessStaff/bob');
  for (const patch of [
    { active: false },
    { role: 'author' },
    { email: 'different@example.test' },
    { expiresAt: Timestamp.fromMillis(1000) },
  ]) {
    await grant.set({ ...active, email: 'bob@example.test', ...patch });
    await assert.rejects(begin());
    await assert.rejects(call('bob', 'list'));
  }
  await grant.set({ ...active, email: 'bob@example.test' });
  await db.doc('serviceTickets/src').update({ status: 'cancelled' });
  await assert.rejects(begin());
  await call('admin', 'transition', {
    id,
    revision: 2,
    status: 'cancelled',
    note: 'Заказ отменён',
  });
});
test('Direct mobility resolves destination via canonical supplier listing', async () => {
  const { id } = await call('admin', 'create', {
    ...info,
    source: 'directOrders',
    requestId: 'direct',
  });
  await db.doc('catalogOfferings/scooter').update({ ownerId: 'other' });
  await assert.rejects(
    call('alice', 'transition', { id, revision: 1, status: 'working' }),
  );
});
