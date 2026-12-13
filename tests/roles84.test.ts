import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { initLedger, ledgerDb } from '../server/ledger';
import { businessCommand } from '../server/businessTasks';
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
process.env.LEDGER_PROJECT_ID = 'demo-roles84';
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
    await db.doc(source + '/src').set({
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
before(async () => {
  for (const [uid, role] of Object.entries({
    manager: 'sales',
    manager2: 'sales',
    dispatch: 'dispatcher',
  }))
    await db
      .doc('businessStaff/' + uid)
      .set({ ...active, role, email: uid + '@example.test' });
  const lead = {
    enquiryType: 'service_enquiry',
    destinationId: 'phuket',
    subjectTitle: 'Уборка',
    status: 'scheduled',
    message: 'Текст клиента',
    email: 'Private',
  };
  await db.doc('enquiries/lead').set(lead);
  await db.doc('enquiries/other').set({ ...lead, destinationId: 'other' });
  await db
    .doc('enquiries/help')
    .set({ ...lead, enquiryType: 'life_situation' });
});
test('Dispatch work, acceptance, isolation and immediate revocation', async () => {
  await assert.rejects(call('dispatch', 'salesList'));
  await assert.rejects(call('dispatch', 'list', { destination: 'other' }));
  const orders = await call('dispatch', 'orders', { source: 'bookings' });
  assert.equal(orders.rows[0].id, 'src');
  assert.ok(!JSON.stringify(orders).includes('Private'));
  const { id } = await call('dispatch', 'create', info);
  await call('alice', 'transition', { id, status: 'working', revision: 1 });
  await call('alice', 'transition', {
    id,
    status: 'submitted',
    revision: 2,
    note: 'Готово',
  });
  await call('dispatch', 'transition', { id, status: 'done', revision: 3 });
  await db.doc('businessStaff/dispatch').update({ active: false });
  await assert.rejects(call('dispatch', 'list'));
});
test('Sales claims, private messages, stale revisions, takeover and owner release', async () => {
  const list = async (uid: string) => (await call(uid, 'salesList')).rows;
  const initial = await list('manager');
  assert.equal(initial.length, 1);
  assert.equal(initial[0].messages, undefined);
  const id = 'lead',
    due = info.due;
  await assert.rejects(call('manager', 'create', info));
  await assert.rejects(
    call('manager', 'salesClaim', { id: 'other', revision: 0, due }),
  );
  const managers = ['manager', 'manager2'];
  const attempts = await Promise.allSettled(
    managers.map((u) => call(u, 'salesClaim', { id, revision: 0, due })),
  );
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1);
  const winner = attempts.findIndex((a) => a.status === 'fulfilled'),
    uid = managers[winner],
    second = managers[1 - winner];
  const [row] = await list(uid);
  assert.equal(row.messages[0].text, 'Текст клиента');
  assert.ok(!JSON.stringify(row).includes('Private'));
  assert.equal((await list(second))[0].messages, undefined);
  const payload = { id, revision: 1, updated: row.updated, reply: 'Ответ' };
  await assert.rejects(call(second, 'salesReply', payload));
  await call(uid, 'salesReply', payload);
  await assert.rejects(call(uid, 'salesReply', payload));
  const data = (await db.doc('enquiries/lead').get()).data()!;
  assert.equal(data.status, 'scheduled');
  assert.equal(data.messages.at(-1).text, 'Ответ');
  await db
    .doc('businessStaff/' + uid)
    .update({ expiresAt: Timestamp.fromMillis(1) });
  await assert.rejects(list(uid));
  await call(second, 'salesClaim', { id, revision: 2, due });
  await call('admin', 'salesRelease', { id, revision: 3 });
  assert.equal((await list(second))[0].messages, undefined);
  assert.equal(
    (await db.collection('businessOperations/phuket/sales/lead/events').get())
      .size,
    4,
  );
});
test('Supervisor reassigns a lead, combined dispatcher handles both queues, stale staff and overdue work surfaced across pages', async () => {
  const expiresAt = Timestamp.fromMillis(Date.now() + 3600000);
  await db.doc('businessStaff/manager').update({ expiresAt });
  await db
    .doc('businessStaff/manager2')
    .update({ expiresAt, role: 'sales_dispatcher' });
  const sellers = await call('admin', 'salesTeam');
  assert.deepEqual(
    sellers.rows.map((r: any) => r.id),
    ['manager', 'manager2'],
  );
  assert.ok(
    (await call('manager2', 'employees')).rows.some(
      (r: any) => r.id === 'alice',
    ),
  );
  await assert.rejects(call('manager2', 'salesTeam'));
  const batch = db.batch();
  for (let i = 0; i < 205; i++)
    batch.set(db.doc('enquiries/a' + i), {
      status: 'closed',
      destinationId: 'phuket',
    });
  await batch.commit();
  const page = await call('admin', 'attention', { kind: 'sales' });
  assert.equal(page.open, 0);
  assert.ok(page.cursor);
  const read = async () =>
    call('admin', 'attention', { kind: 'sales', cursor: page.cursor });
  assert.deepEqual((await read()).rows[0].reasons, ['unassigned']);
  const id = 'lead',
    due = info.due,
    manager = 'manager';
  const row = async () =>
    (await call('admin', 'salesList', { focus: id })).rows[0];
  const assign = { id, manager, due, revision: (await row()).revision };
  await assert.rejects(call('manager2', 'salesAssign', assign));
  await assert.rejects(
    call('admin', 'salesAssign', { ...assign, manager: 'alice' }),
  );
  await call('admin', 'salesAssign', assign);
  await assert.rejects(call('admin', 'salesAssign', assign));
  assert.equal((await read()).rows.length, 0);
  await db
    .doc('businessOperations/phuket/sales/lead')
    .update({ due: '2022-01-01T00:00:00.000Z' });
  await db.doc('businessStaff/manager').update({ active: false });
  assert.deepEqual((await read()).rows[0].reasons, ['expired', 'late']);
  await call('admin', 'salesAssign', {
    ...assign,
    manager: 'manager2',
    revision: (await row()).revision,
  });
  assert.equal((await row()).manager, 'manager2');
  await assert.rejects(call('manager2', 'attention', { kind: 'sales' }));
  await assert.rejects(call('manager2', 'salesList', { focus: id }));
  const task = await call('manager2', 'create', { ...info, requestId: 'new' });
  await call('alice', 'transition', {
    id: task.id,
    revision: 1,
    status: 'blocked',
    note: 'Не хватает данных',
  });
  assert.deepEqual(
    (await call('admin', 'attention', { kind: 'tasks' })).rows[0].reasons,
    ['blocked'],
  );
  assert.equal(
    (await call('admin', 'list', { focus: task.id })).rows.length,
    1,
  );
  await db.doc('businessStaff/manager2').update({ active: false });
  await assert.rejects(call('manager2', 'salesList'));
  await assert.rejects(call('manager2', 'list'));
});
