import { directTotals } from '../src/domain/directReport';
import { connectFirestoreEmulator, doc, getDocFromServer, getFirestore as clientDb, writeBatch, serverTimestamp, setDoc } from 'firebase/firestore';
import { changePublication, type SupplierListing } from '../src/services/supplierPublication';
import { parseCredits, reconcileCredits } from '../src/domain/bankReconciliation';
import { it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { initializeApp as init, deleteApp as close } from 'firebase/app';
import { getAuth as clientAuth, connectAuthEmulator, signInWithEmailAndPassword } from 'firebase/auth';
import type { DirectInput, DirectOrder, DirectCommand, DirectRole } from '../src/domain/direct';

const projectId = 'demo-onestop';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST!;
for (const target of [process.env.FIRESTORE_EMULATOR_HOST, authHost]) {
  assert.match(target || '', /^(localhost|127\.0\.0\.1):\d+$/);
}
const app = initializeApp({ projectId }, 'direct-test');
const db = getFirestore(app);
const actors = ['buyer', 'supplier', 'admin', 'other'] as const;
type Actor = (typeof actors)[number];
const clients = actors.map((name) => init({ projectId, apiKey: 'demo-test' }, 'direct-' + name));
const users = {} as Record<Actor, { uid: string; token: string }>;
const port = process.env.DIRECT_TEST_PORT ?? '3178';
assert.match(port, /^[0-9]{4,5}$/);
const origin = 'http://127.0.0.1:' + port;
let server: ChildProcess;
const provider = db.collection('serviceProviders').doc();
const offering = db.collection('catalogOfferings').doc();
const vertical = db.collection('catalogVerticals').doc();
const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

before(async () => {
  for (const [index, actor] of actors.entries()) {
    const email = actor + crypto.randomUUID() + '@example.test';
    const password = crypto.randomUUID();
    const { uid } = await getAuth(app).createUser({ email, password, emailVerified: true });
    const auth = clientAuth(clients[index]);
    connectAuthEmulator(auth, 'http://' + authHost, { disableWarnings: true });
    const token = await (await signInWithEmailAndPassword(auth, email, password)).user.getIdToken();
    users[actor] = { uid, token };
  }
  await db.doc('admins/' + users.admin.uid).set({ uid: users.admin.uid });
  const listing = {
    ownerId: users.supplier.uid,
    approvalStatus: 'approved',
    priceAmount: 100,
    destinationId: 'phuket',
  };
  await provider.set({ ...listing, id: provider.id, name: 'Test cleaning', category: 'cleaning' });
  await vertical.set({ id: vertical.id, group: 'services', isActive: true, commissionRate: 0.15 });
  await offering.set({
    ...listing,
    id: offering.id,
    title: 'Test offering',
    pricingUnit: 'per_person',
    capacity: 2,
    managedByInHouseTeam: false,
    verticalId: vertical.id,
    subcategory: 'cleaning',
  });
  server = spawn('node', ['--import', 'tsx', 'server.ts'], {
    env: {
      ...process.env,
      PORT: port,
      DIRECT_COMMISSION_DAYS: '7',
      NODE_ENV: 'production',
      LEDGER_PROJECT_ID: projectId,
      PAYMENT_SIGNING_SECRET: crypto.randomUUID(),
      STRIPE_SECRET_KEY: '',
      ALLOW_SIMULATED_PAYMENTS: 'false',
    },
    stdio: 'inherit',
  });
  for (let i = 0; i < 70; i++) {
    if (server.exitCode !== null) throw Error('Direct test server exited');
    if (
      await fetch(origin + '/readyz')
        .then((r) => r.ok)
        .catch(() => false)
    )
      return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw Error('Direct test server unavailable');
});
after(async () => {
  server?.kill();
  await Promise.all(clients.map((c) => close(c)));
  await deleteApp(app);
});

async function call(actor: Actor | 'guest', path: string, body?: DirectInput | DirectCommand | {kind:'vehicle',assetId:string,action?:'lookup',members?:{source:string;listingId:string}[]}, status = 200) {
  const request = () => fetch(origin + '/api/ledger/direct' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(actor === 'guest' ? {} : { Authorization: 'Bearer ' + users[actor].token }),
    },
    body: JSON.stringify(body),
  });
  let res = await request();
  // Respect the API's 180 requests/minute quota during the combined integration run.
  if (res.status === 429 && status !== 429) {
    await res.text();
    await new Promise((resolve) => setTimeout(resolve, 61_000));
    res = await request();
  }
  const text = await res.text();
  assert.equal(
    res.status,
    status,
    [actor, path, body && 'action' in body && body.action, text.slice(0, 140)].join(' '),
  );
  return res.ok ? JSON.parse(text) : null;
}
const list = (actor: Actor, role: DirectRole): Promise<DirectOrder[]> => call(actor, '?role=' + role);
const command = (actor: Actor, body: DirectCommand, status = 200) => call(actor, '/action', body, status);
function input(): DirectInput {
  return {
    requestId: crypto.randomUUID(),
    source: 'serviceProviders',
    listingId: provider.id,
    quantity: 1,
    date,
    amountUsd: 100,
    notes: 'Synthetic order',
  };
}
async function create(payload = input()): Promise<string> {
  const result = await call('buyer', '/create', payload);
  assert.equal(result.duplicate, false);
  assert.ok(result.id);
  return result.id;
}
async function order(id: string, role: DirectRole = 'buyer') {
  const result = (await list(role, role)).find((row) => row.id === id);
  assert.ok(result, role + ' order missing');
  return result;
}
async function race(actor: Actor, body: DirectCommand) {
  const results = await Promise.all([command(actor, body), command(actor, body)]);
  assert.ok(results.every((row) => row.ok === true));
  assert.deepEqual(results.map((row) => row.duplicate).sort(), [false, true]);
}
function receipt(id: string): DirectCommand {
  return { id, action: 'receive', reference: 'receipt-' + id, amountUsd: 100 };
}
async function received() {
  const id = await create();
  await command('supplier', { id, action: 'accept' });
  await command('supplier', receipt(id));
  return id;
}

it('requires login, lists only the correct parties and creates exactly one order and its notifications', async () => {
  const payload = input();
  await call('guest', '?role=buyer', undefined, 401);
  await call('guest', '/create', payload, 401);
  await call('supplier', '?role=admin', undefined, 403);
  const results = await Promise.all([call('buyer', '/create', payload), call('buyer', '/create', payload)]);
  const id = results[0].id;
  assert.equal(id, results[1].id);
  assert.deepEqual(results.map((result) => result.duplicate).sort(), [false, true]);
  await call('buyer', '/create', { ...payload, notes: 'Different details' }, 409);
  await call('guest', '/action', { id, action: 'cancel', reason: 'Cancelled for testing' }, 401);
  const row = await order(id);
  assert.equal(row.buyerId, users.buyer.uid);
  assert.equal(row.supplierId, users.supplier.uid);
  assert.equal(row.status, 'requested');
  assert.equal(row.amountUsd, 100);
  assert.equal(row.commissionUsd, 0);
  assert.equal((await order(id, 'supplier')).commissionUsd, 12);
  assert.equal(row.collectedUsd, 0);
  assert.equal((await order(id, 'supplier')).status, 'requested');
  assert.equal((await order(id, 'admin')).status, 'requested');
  for (const role of ['buyer', 'supplier'] as const) {
    assert.ok(!(await list('other', role)).some((o) => o.id === id));
    const note = await db.doc('users/' + users[role].uid + '/notifications/' + id).get();
    assert.equal(note.get('referenceId'), id);
  }
  const audit = await db.doc('auditLog/create_' + id).get();
  assert.equal(audit.get('by'), users.buyer.uid);
  assert.equal(audit.get('commissionUsd'), 12);
  assert.equal((await db.collection('invoices').where('referenceId', '==', id).get()).size, 0);
  await command('other', { id, action: 'cancel', reason: 'Cancelled for testing' }, 403);
  await command('buyer', { id, action: 'cancel', reason: 'Cancelled for testing' });
  await command('supplier', { id, action: 'accept' }, 409);
  assert.equal((await order(id)).status, 'cancelled');
});

it('checks server price, date, capacity and category commission at booking, rejects inactive categories', async () => {
  const payload: DirectInput = {
    ...input(),
    source: 'catalogOfferings',
    listingId: offering.id,
    quantity: 2,
    amountUsd: 200,
  };
  await call('buyer', '/create', { ...payload, amountUsd: 199 }, 409);
  await call('buyer', '/create', { ...payload, date: '2000-01-01' }, 409);
  await call('buyer', '/create', { ...payload, quantity: 3, amountUsd: 300 }, 409);
  const id = await create(payload);
  assert.equal((await order(id, 'admin')).commissionUsd, 30);
  assert.equal((await db.doc('directOrders/' + id).get()).get('quantity'), 2);
  await vertical.update({ isActive: false });
  await call('buyer', '/create', { ...payload, requestId: crypto.randomUUID() }, 409);
  await command('supplier', { id, action: 'cancel', reason: 'Cancelled for testing' });
  assert.equal((await order(id)).status, 'cancelled');
});

it('supplier receives the exact buyer payment, completes work, buyer approves and admin collects commission in parts', async () => {
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':');
  const [customer, supplier, operator] = clients.slice(0, 3).map(app => {
    const client = clientDb(app);
    connectFirestoreEmulator(client, host, Number(port));
    return client;
  });
  const listingId = db.collection('serviceProviders').doc().id;
  const path = 'serviceProviders/' + listingId;
  await setDoc(doc(supplier, path), {
    id: listingId, ownerId: users.supplier.uid, destinationId: 'phuket', approvalStatus: 'pending',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), priceAmount: 100, description: 'Synthetic',
    name: 'Synthetic service', category: 'legal', verifiedBadge: false, rating: 0, priceRate: '$100 / Session',
  });
  const read = async (client: typeof operator) => (await getDocFromServer(doc(client, path))).data() as SupplierListing;
  await assert.rejects(read(customer), { code: 'permission-denied' });
  await changePublication(operator, await read(operator), { type: 'approve' });
  const live = await read(customer);
  const id = await create({ ...input(), listingId: live.id, amountUsd: live.priceAmount! });
  await command('buyer', { id, action: 'accept' }, 403);
  await command('supplier', { id, action: 'complete' }, 409);
  await race('supplier', { id, action: 'accept' });
  assert.equal((await order(id)).status, 'accepted');
  await command('supplier', { ...receipt(id), amountUsd: 99 }, 409);
  await race('supplier', receipt(id));
  assert.equal((await order(id)).status, 'received');
  await command('buyer', { id, action: 'approve' }, 409);
  await race('supplier', { id, action: 'complete' });
  assert.equal((await order(id)).status, 'completed');
  await command('supplier', { id, action: 'approve' }, 403);
  const first: DirectCommand = { id, action: 'collect', reference: 'bank-' + id, amountUsd: 5 };
  await command('admin', first, 409);
  await race('buyer', { id, action: 'approve' });
  const approved = await order(id, 'supplier');
  assert.equal(approved.status, 'approved');
  assert.ok(approved.approvedAt && approved.dueAt);
  assert.equal(Date.parse(approved.dueAt) - Date.parse(approved.approvedAt), 7 * 86400000);
  await command('admin', { id, action: 'remind' }, 409);
  assert.equal(approved.collectedUsd, 0);
  await command('supplier', first, 403);
  await command('supplier', { ...first, action: 'claim' });
  const pending = await order(id, 'admin');
  assert.equal(pending.collectedUsd, 0);
  assert.equal(pending.claim?.amountUsd, 5);
  // A submitted claim and a matching statement still need independent approval.
  const day = new Date().toISOString().slice(0, 10);
  const header = 'reference,date,currency,amount';
  const deposit = `bank-${id},${day},USD,5.00`;
  const credits = parseCredits([header, deposit].join('\n'));
  const claimed = reconcileCredits([pending], credits);
  assert.equal(claimed.matchedCents, 0);
  assert.equal(claimed.differences[0].state, 'claim');
  const buyer = await order(id);
  assert.ok(!('claim' in buyer) && !('dueAt' in buyer) && !('commissionRatePct' in buyer));
  await command('admin', { ...first, amountUsd: 6 }, 409);
  await command('admin', { ...first, reference: 'different-' + id }, 409);
  await race('admin', first);
  const partial = await order(id, 'admin');
  assert.equal(partial.collectedUsd, 5);
  assert.equal(partial.payments.length, 1);
  assert.ok(!partial.claim);
  const last: DirectCommand = { id, action: 'collect', reference: 'last-' + id, amountUsd: 7 };
  await command('admin', { ...last, amountUsd: 8 }, 409);
  await command('supplier', { ...last, action: 'claim', amountUsd: 8 }, 409);
  await command('supplier', { ...last, action: 'claim' });
  await command('admin', { id, action: 'reject', reason: 'Incorrect transfer reference' });
  assert.ok(!(await order(id, 'supplier')).claim);
  await race('admin', { ...last, reference: 'final-' + id });
  const paid = await order(id, 'admin');
  assert.equal(paid.payments.length, 2);
  const missing = reconcileCredits([paid], credits);
  assert.equal(missing.matchedCents, 500);
  assert.equal(missing.differences[0].state, 'missingBank');
  const statement = [header, deposit, `final-${id},${day},USD,7.00`].join('\n');
  const verified = reconcileCredits([paid], parseCredits(statement));
  assert.deepEqual(verified, { matched: 2, matchedCents: 1200, differences: [], invalidOrders: 0 });
  const duplicate = reconcileCredits([paid], parseCredits(statement + '\n' + deposit));
  assert.equal(duplicate.matchedCents, 700);
  assert.equal(duplicate.differences[0].state, 'duplicate');
  const masked = await order(id);
  assert.deepEqual(masked.payments, []);
  assert.equal(masked.commissionUsd, 0);
  assert.equal(masked.collectedUsd, 0);
  assert.equal(paid.collectedUsd, paid.commissionUsd);
  assert.equal(
    paid.payments.reduce((sum, row) => sum + row.amountUsd, 0),
    12,
  );
  await command('admin', { ...last, amountUsd: 1, reference: 'extra-' + id }, 409);
  await changePublication(operator, await read(operator), { type: 'withdraw' });
  await assert.rejects(read(customer), { code: 'permission-denied' });
  assert.equal((await db.doc('directOrders/' + id).get()).get('collectedUsd'), 12);
});

it('a dispute blocks approval until administrator resolution', async () => {
  const id = await received();
  await command('supplier', { id, action: 'complete' });
  await command('buyer', { id, action: 'dispute', reason: 'Missing service item' });
  assert.ok((await order(id, 'admin')).dispute);
  await command('buyer', { id, action: 'approve' }, 409);
  const resolve: DirectCommand = { id, action: 'resolve', reason: 'Missing item delivered' };
  await command('supplier', resolve, 403);
  await command('admin', resolve);
  assert.ok(!(await order(id)).dispute);
  await command('buyer', { id, action: 'approve' });
  assert.equal((await order(id)).status, 'approved');
  await db.doc('directOrders/' + id).update({ dueAt: new Date(Date.now() - 86400000).toISOString() });
  await command('admin', { id, action: 'remind' });
  assert.ok((await order(id, 'admin')).lastReminderAt);
});

it('records a full refund against a disputed receipt without accruing commission', async () => {
  const id = await received();
  await command('buyer', { id, action: 'dispute', reason: 'Supplier cannot attend' });
  const refund: DirectCommand = { id, action: 'refund', amountUsd: 100, reference: 'refund-' + id };
  await command('supplier', refund, 403);
  await command('admin', { ...refund, amountUsd: 99 }, 409);
  await command('admin', refund);
  const row = await order(id, 'admin');
  assert.equal(row.status, 'refunded');
  assert.ok(row.refundedAt && !row.dispute);
  assert.equal(row.collectedUsd, 0);
  await command('supplier', { id, action: 'complete' }, 409);
  await command('admin', { id, action: 'collect', amountUsd: 12, reference: 'closed-' + id }, 409);
});

it('participants can coordinate delivery without changing any balance or exposing the thread to another client', async () => {
  const id = await create();
  const cmd: DirectCommand = {
    id,
    action: 'message',
    messageId: crypto.randomUUID(),
    reason: 'Meet at reception',
  };
  await command('other', cmd, 403);
  await race('buyer', cmd);
  await command('buyer', { ...cmd, reason: 'Different text' }, 409);
  await command('supplier', { ...cmd, messageId: crypto.randomUUID(), reason: 'Confirmed' });
  const row = await order(id, 'admin');
  assert.deepEqual(
    row.messages?.map((m) => m.sender),
    ['buyer', 'supplier'],
  );
  assert.equal(row.collectedUsd, 0);
  assert.equal(row.termDays, 7);
  assert.equal(row.status, 'requested');
  assert.equal((await list('other', 'buyer')).length, 0);
});
it('a commission receipt cannot be applied to two orders or reused across rails', async () => {
  const ids = [await received(), await received()];
  for (const id of ids) {
    await command('supplier', { id, action: 'complete' });
    await command('buyer', { id, action: 'approve' });
  }
  const payment: DirectCommand = {
    id: ids[0],
    action: 'collect',
    amountUsd: 12,
    reference: 'WIRE-' + crypto.randomUUID(),
  };
  await command('admin', payment);
  await command('admin', { ...payment, id: ids[1], reference: payment.reference!.toLowerCase() }, 409);
  const ref = 'PLATFORM-' + crypto.randomUUID();
  const { createHash } = await import('node:crypto');
  await db
    .doc('auditLog/offline_' + createHash('sha256').update(ref.toUpperCase()).digest('hex'))
    .set({ action: 'confirm_transfer' });
  await command('admin', { ...payment, id: ids[1], reference: ref }, 409);
  assert.equal((await order(ids[1], 'admin')).collectedUsd, 0);
});

for (const [group, pricingUnit, quantity, commissionUsd] of [
  ['experiences', 'per_person', 2, 18],
  ['mobility', 'per_trip', 1, 10],
  ['custom', 'per_hour', 2, 14],
  ['services', 'per_visit', 1, 15],
] as const) {
  const scenario = group === 'services'
    ? 'buyer order through supplier delivery, commission collection and bank reconciliation'
    : 'rejects non-service orders without creating a commission obligation';
  it(`direct catalog ${group}: ${scenario}`, async () => {
    const category = db.collection('catalogVerticals').doc();
    const listing = db.collection('catalogOfferings').doc();
    await category.create({
      id: category.id, group, isActive: true, commissionRate: commissionUsd / 100,
    });
    await listing.create({
      id: listing.id, verticalId: category.id, ownerId: users.supplier.uid,
      destinationId: 'phuket', approvalStatus: 'approved', managedByInHouseTeam: false,
      title: 'Synthetic ' + group, subcategory: group, pricingUnit, capacity: 2,
      priceAmount: 100 / quantity,
    });
    const payload: DirectInput = { ...input(), source: 'catalogOfferings', listingId: listing.id, quantity };
    if (group !== 'services') {
      // Use a valid quote so the only reason for rejection is the unsupported group.
      await call('buyer', '/create', payload, 409);
      assert.equal((await db.collection('directOrders').where('listingId', '==', listing.id).get()).size, 0);
      assert.equal((await db.collection('auditLog').where('listingId', '==', listing.id).get()).size, 0);
      return;
    }
    await call('buyer', '/create', { ...payload, amountUsd: 99 }, 409);
    const id = await create(payload);
    const retry = await call('buyer', '/create', payload);
    assert.equal(retry.id, id);
    assert.equal(retry.duplicate, true);
    const requested = await order(id, 'supplier');
    assert.equal(requested.status, 'requested');
    assert.equal(requested.amountUsd, 100);
    assert.equal(requested.quantity, quantity);
    assert.equal(requested.commissionUsd, commissionUsd);
    assert.equal((await db.doc('auditLog/create_' + id).get()).get('listingId'), listing.id);

    // A later tariff change must not alter the accepted order's original economics.
    await category.update({ commissionRate: 0.25 });
    await command('supplier', { id, action: 'accept' });
    await command('supplier', receipt(id));
    assert.equal((await order(id)).status, 'received');
    await command('supplier', { id, action: 'complete' });
    assert.equal((await order(id)).status, 'completed');
    const reference = 'BANK-' + crypto.randomUUID();
    const payment: DirectCommand = { id, action: 'collect', amountUsd: commissionUsd, reference };
    await command('admin', payment, 409);
    await command('buyer', { id, action: 'approve' });
    await command('supplier', { ...payment, action: 'claim' });
    const pending = await order(id, 'admin');
    assert.equal(pending.status, 'approved');
    assert.equal(pending.claim?.amountUsd, commissionUsd);
    assert.equal(pending.collectedUsd, 0);
    await command('admin', payment);
    const paid = await order(id, 'admin');
    assert.equal(paid.commissionUsd, commissionUsd);
    assert.equal(paid.collectedUsd, commissionUsd);
    assert.equal(paid.payments.length, 1);
    assert.ok(!paid.claim);
    const day = paid.payments[0].at.slice(0, 10);
    const statement = `reference,date,currency,amount\n${reference},${day},USD,${commissionUsd}.00`;
    assert.deepEqual(reconcileCredits([paid], parseCredits(statement)), {
      matched: 1, matchedCents: commissionUsd * 100, differences: [], invalidOrders: 0,
    });
    const buyer = await order(id);
    assert.equal(buyer.commissionUsd, 0);
    assert.deepEqual(buyer.payments, []);
    assert.equal((await db.collection('invoices').where('referenceId', '==', id).get()).size, 0);
  });
}

it('platform-only prevents new supplier orders without changing earlier orders or retries', async () => {
  const request = input();
  const id = await create(request);
  const policy = db.doc('paymentPolicies/serviceProviders');
  await policy.set({ recipient: 'platform' });
  try {
    await call('buyer', '/create', input(), 409);
    assert.deepEqual(await call('buyer','/create',request), {id, duplicate: true});
    await command('supplier', {id,action:'accept'});
    assert.equal((await order(id)).status,'accepted');
    await policy.set({recipient:'supplier'});
    assert.ok(await create());
  } finally {
    await policy.delete();
  }
});

it('a listing override follows its supplier and cannot reroute earlier orders', async () => {
  const base = db.doc('paymentPolicies/serviceProviders');
  const override = base.collection('items').doc(provider.id);
  const ownerId = users.supplier.uid;
  try {
    await base.set({recipient:'platform'});
    await override.set({ownerId,recipient:'supplier'});
    const request = input();
    const id = await create(request);
    await override.set({ownerId,recipient:'inherit'});
    await call('buyer','/create',input(),409);
    assert.deepEqual(await call('buyer','/create',request),{id,duplicate:true});
    await override.set({ownerId:'formerOwner',recipient:'supplier'});
    await call('buyer','/create',input(),409);
    await base.set({recipient:'both'});
    await override.set({ownerId,recipient:'platform'});
    await call('buyer','/create',input(),409);
  } finally {
    await override.delete();
    await base.delete();
  }
});

for (const [source, kind, quantity, durationUnit, amountUsd, expectedFee] of [
  ['properties', 'nightly unit', 2, 'days', 100, 15],
  ['properties', 'monthly unit', 1, 'months', 1000, 80],
  ['stays', 'nightly stay', 2, 'days', 100, 15],
  ['stays', 'monthly stay', 1, 'months', 1000, 80],
  ['charters', 'weekly car', 7, 'days', 280, 50.4],
  ['charters', 'daily charter', 2, 'days', 100, 18],
  ['charters', 'weekly charter', 7, 'days', 280, 50.4],
  ['mobility', 'mobility', 2, 'days', 100, 10],
] as const) {
  it(
    'direct rental ' + kind + ': lock, cancellation, refund, deposit return and commission collection',
    async () => {
      const listing = db.collection(source === 'mobility' ? 'catalogOfferings' : source).doc();
      const policy = db.doc('paymentPolicies/' + source);
      const previousPolicy = await policy.get();
      const ownerId = users.supplier.uid;
      const unit = listing.collection('unitTypes').doc();
      const category = db.collection('catalogVerticals').doc();
      const common = {
        id: listing.id,
        ownerId,
        approvalStatus: 'approved',
        destinationId: 'phuket',
        title: 'Synthetic ' + kind,
      };
      const batch = db.batch();
      if (source === 'properties') {
        batch.create(listing, {
          ...common,
          propertyClass: 'condo',
          dealModes: ['rent_short', 'rent_long'],
          legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-01-01' },
          minPricePerNight: 40,
          minPricePerMonth: 800,
        });
        batch.create(unit, {
          id: unit.id,
          propertyId: listing.id,
          name: 'Test unit',
          availableFrom: 'Available Now',
          ownerId,
          pricePerNight: 50,
          pricePerMonth: 1000,
          availableCount: 1,
          availabilityStatus: 'available',
        });
      } else if (source === 'stays') {
        batch.create(listing, { ...common, pricePerNight: 50, pricePerMonth: 1000 });
      } else if (source === 'charters') {
        batch.create(listing, {
          ...common,
          category: kind === 'weekly car' ? 'car' : 'yacht',
          pricePerDay: 50,
          pricePerWeek: 280,
          capacity: 4,
        });
      } else {
        batch.create(category, { id: category.id, isActive: true, group: 'mobility', commissionRate: 0.1 });
        batch.create(listing, {
          ...common,
          verticalId: category.id,
          subcategory: 'car',
          pricingUnit: 'per_day',
          priceAmount: 50,
          capacity: 1,
          managedByInHouseTeam: false,
        });
      }
      batch.set(policy, { recipient: 'supplier' });
      await batch.commit();
      try {
        const pickup = source === 'mobility' || source === 'charters' ? {lat:7.85,lng:98.32} : undefined;
        const request = (): DirectInput => ({
          ...(pickup ? {deliveryPoint:pickup} : {}),
          source,
          listingId: listing.id,
          ...(source === 'properties' ? { unitId: unit.id } : {}),
          requestId: crypto.randomUUID(),
          quantity,
          durationUnit,
          date,
          amountUsd,
        });
        const locks = async (id: string) =>
          (await db.collection('inventoryLocks').where('bookingId', '==', id).get()).size;
        const row = async (id: string) => (await db.doc('directOrders/' + id).get()).data() as DirectOrder;
        const depositUsd = 25;
        const total = amountUsd + depositUsd;
        await call('buyer', '/create', { ...request(), amountUsd: amountUsd - 1 }, 409);
        const original = request();
        const first = await create(original);
        assert.deepEqual((await row(first)).deliveryPoint, pickup);
        assert.deepEqual(await call('buyer', '/create', original), {id: first, duplicate: true});
        const blocked = await locks(first);
        if (durationUnit === 'months') assert.ok(blocked >= 28 && blocked <= 31);
        else assert.equal(blocked, quantity);
        const overlap = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
        await call('other', '/create', { ...request(), date: overlap }, 409);
        await command('buyer', { id: first, action: 'cancel', reason: 'Trip cancelled' });
        assert.equal(await locks(first), 0);
        assert.equal((await db.doc('bookings/' + first).get()).get('status'), 'cancelled');

        const accept = async (id: string) => {
          await command('supplier', { id, action: 'accept', depositUsd });
          if (durationUnit === 'months') {
            await command('supplier', { id, action: 'receive', amountUsd: total, reference: 'paid-' + id }, 409);
            await command('buyer', { id, action: 'agreeDeposit', depositUsd: depositUsd - 1 }, 409);
            assert.equal((await row(id)).status, 'accepted');
          }
          await command('buyer', { id, action: 'agreeDeposit', depositUsd });
          await command('supplier', { id, action: 'receive', amountUsd: total, reference: 'paid-' + id });
          const received = await row(id);
          assert.equal(received.receivedTotalUsd, total);
          assert.equal(directTotals([received]).depositHeld, depositUsd * 100);
          assert.equal(received.amountUsd, amountUsd);
          assert.ok(received.depositReceivedAt && received.depositAgreedAt);
        };
        const cancelled = await create(request());
        await accept(cancelled);
        const refund: DirectCommand = {
          id: cancelled,
          action: 'refund',
          reference: 'refund-' + cancelled,
          amountUsd: total,
        };
        await command('admin', { ...refund, amountUsd }, 409);
        await command('admin', refund);
        const refunded = await row(cancelled);
        assert.equal(refunded.status, 'refunded');
        assert.equal(refunded.refundedTotalUsd, total);
        assert.ok(refunded.depositReturnedAt);
        assert.equal(refunded.collectedUsd, 0);
        assert.equal(await locks(cancelled), 0);
        assert.equal((await db.doc('bookings/' + cancelled).get()).get('directStatus'), 'refunded');

        const id = await create(request());
        assert.equal(await locks(id), blocked);
        await accept(id);
        await command('supplier', { id, action: 'complete' });
        await command('buyer', { id, action: 'approve' }, 409);
        const back: DirectCommand = {
          id,
          action: 'returnDeposit',
          amountUsd: depositUsd,
          reference: 'deposit-' + id,
        };
        await command('buyer', back, 403);
        await command('supplier', back);
        assert.ok((await row(id)).depositReturnedAt);
        await command('buyer', { id, action: 'approve' });
        const { commissionUsd } = await row(id);
        assert.equal(commissionUsd, expectedFee, 'deposit excluded from commission base');
        const money = { id, amountUsd: commissionUsd, reference: 'bank-' + id };
        await command('supplier', { ...money, action: 'claim' });
        assert.equal((await row(id)).collectedUsd, 0);
        await command('admin', { ...money, action: 'collect' });
        const final = await row(id);
        assert.equal(final.status, 'approved');
        const booking = await db.doc('bookings/' + id).get();
        assert.equal(booking.get('status'), 'completed');
        assert.equal(booking.get('directStatus'), 'approved');
        assert.equal(final.collectedUsd, commissionUsd);
        const report = directTotals([final, refunded]);
        assert.equal(report.excluded,0);
        assert.equal(report.volume,amountUsd*100);
        assert.equal(report.collected,commissionUsd*100);
        assert.equal(report.depositHeld,0);
        assert.equal(report.depositReturned,depositUsd*200);
        assert.equal(final.payments.length, 1);
        assert.equal((await db.collection('invoices').where('referenceId', '==', id).get()).size, 0);
      } finally {
        if (previousPolicy.exists) await policy.set(previousPolicy.data()!);
        else await policy.delete();
      }
    },
  );
}

it('direct rental race: one confirmed hold and no double refund after deposit return', async () => {
  const listing = db.collection('charters').doc();
  await listing.set({id:listing.id, ownerId:users.supplier.uid, destinationId:'phuket',title:'Race',
    approvalStatus:'approved',pricePerDay:100,pricePerWeek:600,capacity:1});
  const request = (): DirectInput => ({...input(),source:'charters',listingId:listing.id,durationUnit:'days'});
  await call('buyer','/create',request(),409);
  const override = db.doc('paymentPolicies/charters/items/'+listing.id);
  await override.set({ownerId:users.supplier.uid,recipient:'supplier'});
  const payloads=[request(),request()];
  const attempts = await Promise.all(['buyer','other'].map((actor,i)=>fetch(origin+'/api/ledger/direct/create',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+users[actor as Actor].token},
    body:JSON.stringify(payloads[i])
  })));
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
  const winner = attempts.findIndex(r=>r.ok);
  const {id} = await attempts[winner].json();
  const buyer = winner === 0 ? 'buyer' : 'other';
  const replay=await call(buyer,'/create',payloads[winner]);
  assert.equal(replay.id,id);
  assert.equal(replay.duplicate,true);
  await call(winner===0?'other':'buyer','/create',payloads[1-winner],409);
  assert.equal((await db.collection('directOrders').where('listingId','==',listing.id).get()).size,1);
  await override.set({ownerId:users.supplier.uid,recipient:'platform'});
  await command('supplier',{id,action:'accept',depositUsd:30});
  await command(buyer,{id,action:'agreeDeposit',depositUsd:30});
  await command('supplier',{id,action:'receive',amountUsd:130,reference:'Aß01'},400);
  await command('supplier',{id,action:'receive',amountUsd:130,reference:'race-pay-'+id});
  const back = {id,action:'returnDeposit',amountUsd:30,reference:'race-deposit-'+id} as const;
  await command('supplier',back);
  assert.equal((await command('supplier',back)).duplicate,true);
  await command('admin',{id,action:'refund',amountUsd:130,reference:'race-all-'+id},409);
  await command('admin',{id,action:'refund',amountUsd:100,reference:'race-net-'+id});
  assert.equal((await db.doc('directOrders/'+id).get()).get('refundedTotalUsd'),100);
  assert.equal((await db.collection('inventoryLocks').where('bookingId','==',id).get()).size,0);
});

it('platform and supplier checkout compete for the same charter night atomically', async () => {
  const client = clientDb(clients[3]);
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':');
  connectFirestoreEmulator(client, host, Number(port));
  const userId = users.other.uid;
  for (const mode of ['platform-first', 'supplier-first', 'parallel']) {
    const listing = db.collection('charters').doc();
    const stayId = listing.id;
    await listing.set({ id: stayId, ownerId: users.supplier.uid, destinationId: 'phuket', title: 'Race',
      approvalStatus: 'approved', pricePerDay: 100, pricePerWeek: 600, capacity: 1 });
    await db.doc('paymentPolicies/charters/items/' + stayId).set({ ownerId: users.supplier.uid, recipient: 'both' });
    const id = 'platform_' + stayId;
    const lockId = stayId + '__' + date;
    const platform = async () => {
      const batch = writeBatch(client);
      batch.set(doc(client, 'bookings', id), {
        id, stayId, userId, stayTitle: 'Race', stayOwnerId: users.supplier.uid, destinationId: 'phuket',
        clientName: 'Guest', clientEmail: 'guest@example.test', durationMonths: 1, durationUnit: 'days',
        monthlyRate: 100, totalAmount: 100, status: 'pending', checkInDate: date,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      batch.set(doc(client, 'inventoryLocks', lockId), {
        resourceId: stayId, slot: date, bookingId: id, userId, createdAt: serverTimestamp(),
      });
      return batch.commit().then(() => true, error => {
        assert.equal(error.code, 'permission-denied');
        return false;
      });
    };
    const direct = async () => {
      const response = await fetch(origin + '/api/ledger/direct/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + users.buyer.token },
        body: JSON.stringify({ ...input(), source: 'charters', listingId: stayId, durationUnit: 'days' }),
      });
      assert.ok([200,409].includes(response.status), String(response.status));
      return response.ok;
    };
    const [p, d] = mode === 'parallel' ? await Promise.all([platform(), direct()])
      : mode === 'platform-first' ? [await platform(), await direct()] : [await direct(), await platform()].reverse();
    assert.notEqual(p, d, mode);
    if (mode !== 'parallel') assert.equal(p, mode === 'platform-first');
    const bookings = await db.collection('bookings').where('stayId', '==', stayId).get();
    assert.equal(bookings.size, 1);
    assert.equal(bookings.docs[0].id === id, p);
    assert.equal((await db.doc('inventoryLocks/' + lockId).get()).get('bookingId'), bookings.docs[0].id);
  }
});

it('quote confirmation checks owner and open session and is repeatable without a payment', async () => {
  async function post(path:string, body:unknown, actor:Actor | 'guest', status:number) {
    const response=await fetch(origin+'/api/payments/'+path,{
      method:'POST', headers:{'Content-Type':'application/json',
        ...(actor==='guest'?{}:{Authorization:'Bearer '+users[actor].token})},
      body:JSON.stringify(body),
    });
    assert.equal(response.status,status);
    return response.json();
  }
  const quote=await post('session',{amountUsd:100,paymentMethod:'manager_invoice'},'buyer',200);
  const confirm=(actor:Actor|'guest',status:number,body=quote)=>post('confirm',body,actor,status);
  await confirm('guest',401);
  await confirm('other',403);
  await confirm('buyer',400,{...quote,netAmountUsd:100.1});
  await confirm('buyer',400,{...quote,issuedAt:Date.now()-16*60000});
  await confirm('buyer',403,{...quote,netAmountUsd:101});
  const [first,second]=await Promise.all([confirm('buyer',200),confirm('buyer',200)]);
  assert.deepEqual(first,second);
  assert.equal(first.invoiceStatus,'unpaid');
  assert.equal(first.paymentReference,quote.sessionId);
  const session=db.doc('paymentSessions/'+quote.sessionId);
  assert.equal((await session.get()).get('status'),'open');
  await session.update({status:'cancelled'});
  await confirm('buyer',409);
});

it('public iCal derives only unavailable nights from server inventory, including multi-unit stays',async()=>{
  const listing=db.collection('properties').doc();
  const unit=listing.collection('unitTypes').doc();
  const base=listing.id+'_'+unit.id;
  const date='2036-02-29';
  const url=origin+'/api/ical/'+listing.id+'.ics?unit='+unit.id;
  await listing.set({approvalStatus:'pending'});
  await unit.set({availableCount:2});
  assert.equal((await fetch(url)).status,404);
  await listing.update({approvalStatus:'approved'});
  const reserve=(n:number)=>db.doc('inventoryLocks/'+base+'_u'+n+'__'+date).set({
    resourceId:base+'_u'+n,slot:date,userId:'private_user',bookingId:'private_booking'
  });
  await reserve(1);
  const feed=async()=>{
    const response=await fetch(url);
    assert.equal(response.status,200);
    assert.match(response.headers.get('Content-Type')!,/^text\/calendar/);
    return response.text();
  };
  assert.doesNotMatch(await feed(),/VEVENT/);
  await reserve(2);
  const full=await feed();
  assert.match(full,/DTSTART;VALUE=DATE:20360229\r\nDTEND;VALUE=DATE:20360301/);
  assert.doesNotMatch(full,/private_user|private_booking/);
  assert.equal((await fetch(url+'&blocks=2026-01-01:2026-01-02')).status,400);
  await db.doc('inventoryLocks/'+base+'_u1__'+date).delete();
  assert.doesNotMatch(await feed(),/VEVENT/);
  const stay=db.collection('stays').doc();
  await stay.set({approvalStatus:'approved'});
  await db.doc('inventoryLocks/'+stay.id+'__'+date).set({resourceId:stay.id,slot:date});
  assert.match(await (await fetch(origin+'/api/ical/'+stay.id+'.ics')).text(),/DTSTART;VALUE=DATE:20360229/);
});

it('direct hold expiry releases exactly once, never touches accepted requests and refuses broken locks', async()=>{
  const {expireDirectRequests}=await import('../server/direct');
  const {createDirectOrder}=await import('../server/directOrder');
  const listing=db.collection('charters').doc();
  await listing.set({id:listing.id,ownerId:users.supplier.uid,destinationId:'phuket',title:'Deadline',
    approvalStatus:'approved',pricePerDay:100,pricePerWeek:600,capacity:1});
  await db.doc('paymentPolicies/charters/items/'+listing.id).set({ownerId:users.supplier.uid,recipient:'supplier'});
  const request=():DirectInput=>({...input(),source:'charters',listingId:listing.id,durationUnit:'days'});
  const previous=process.env.DIRECT_REQUEST_HOLD_MINUTES;
  try {
    process.env.DIRECT_REQUEST_HOLD_MINUTES='60';
    const place=async()=>{
      const {id}=await createDirectOrder(db,users.buyer.uid,request(),7);
      return db.doc('directOrders/'+id);
    };
    const ref=await place();
    const row=await ref.get();
    assert.equal(Date.parse(row.get('holdExpiresAt'))-Date.parse(row.get('createdAt')),3600000);
    assert.equal((await expireDirectRequests(db)).released,0);
    const past='2020-01-01T00:00:00.000Z';
    await ref.update({holdExpiresAt:past});
    await command('supplier',{id:ref.id,action:'accept'},409);
    const lock=db.doc('inventoryLocks/'+row.get('lockIds')[0]);
    await lock.update({bookingId:'other'});
    assert.equal((await expireDirectRequests(db)).failed,1);
    assert.equal((await ref.get()).get('status'),'requested');
    await lock.update({bookingId:ref.id});
    const runs=await Promise.all([expireDirectRequests(db),expireDirectRequests(db)]);
    assert.equal(runs[0].released+runs[1].released,1);
    assert.equal((await ref.get()).get('status'),'cancelled');
    assert.equal((await db.doc('bookings/'+ref.id).get()).get('status'),'cancelled');
    assert.equal((await lock.get()).exists,false);
    const audit=await db.collection('auditLog').where('orderId','==',ref.id).get();
    assert.equal(audit.docs.filter(d=>d.get('action')==='direct_cancel').length,1);
    const accepted=await place();
    await command('supplier',{id:accepted.id,action:'accept'});
    assert.equal((await accepted.get()).get('holdExpiresAt'),undefined);
    assert.equal((await expireDirectRequests(db)).released,0);
    assert.equal((await lock.get()).get('bookingId'),accepted.id);
  } finally {
    if (previous===undefined) delete process.env.DIRECT_REQUEST_HOLD_MINUTES;
    else process.env.DIRECT_REQUEST_HOLD_MINUTES=previous;
  }
});

it('stale offline bookings cannot hide a later expired checkout or cancel an open Stripe session', async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  const {sweepExpiredHolds} = await import('../server/ledger');
  const batch = db.batch();
  const stale = {status:'pending', createdAt:new Date('2001-01-01'), paymentMethod:'bank_wire'};
  for (let i=0;i<50;i++) batch.create(db.doc('bookings/olderOffline'+i), stale);
  const online = {...stale,createdAt:new Date('2001-01-02'),paymentMethod:'card'};
  const expired = db.doc('bookings/oldCheckout');
  const open = db.doc('bookings/openStripe');
  const lock = db.doc('inventoryLocks/oldCheckout');
  batch.create(expired,online);
  batch.create(lock,{bookingId:expired.id});
  batch.create(open,{...online,paymentReference:'openQuote'});
  batch.create(db.doc('paymentSessions/openQuote'),{stripeSessionId:'test_session'});
  await batch.commit();
  await sweepExpiredHolds(db);
  assert.equal((await expired.get()).get('status'),'pending');
  await sweepExpiredHolds(db);
  assert.equal((await expired.get()).get('status'),'cancelled');
  assert.equal((await lock.get()).exists,false);
  assert.equal((await open.get()).get('status'),'pending');
  assert.equal((await db.doc('bookings/olderOffline0').get()).get('status'),'pending');
});

it('OSS-01: a public-looking seed cannot create a supplier order or expose calendar dates', async () => {
  const sample=db.doc('serviceProviders/prov_1');
  await sample.set({...(await provider.get()).data(), id:sample.id});
  await call('buyer','/create',{...input(),listingId:sample.id},409);
  assert.equal((await db.collection('directOrders').where('listingId','==',sample.id).get()).size,0);
  await db.doc('stays/stay_1').set({approvalStatus:'approved'});
  assert.equal((await fetch(origin+'/api/ical/stay_1.ics')).status,404);
});

it('linked supplier terms price a new service order and preserve the original snapshot', async () => {
  const contract = db.collection('partnerAccounts').doc();
  await contract.set({userId:users.supplier.uid,status:'approved',commissionOverridePct:12.5,destinationId:'phuket',track:'service_provider'});
  const listing = db.collection('serviceProviders').doc();
  await listing.set({id:listing.id,ownerId:users.supplier.uid,partnerId:contract.id,approvalStatus:'approved',
    destinationId:'phuket',name:'QA legal',category:'legal',priceAmount:135});
  const id = await create({...input(),listingId:listing.id,amountUsd:135});
  const snapshot = await order(id,'admin');
  assert.equal((await db.doc('directOrders/' + id).get()).get('commissionRatePct'),12.5);
  assert.equal(snapshot.commissionUsd,16.88);
  assert.equal(snapshot.collectedUsd,0);
  await contract.update({commissionOverridePct:10,status:'suspended'});
  await command('supplier',{id,action:'accept'},409);
  assert.equal((await order(id,'admin')).status,'requested');
  await contract.update({status:'approved'});
  await command('supplier',{id,action:'accept'});
  await contract.update({status:'suspended'});
  await command('supplier',{id,action:'accept'});
  assert.equal((await order(id,'admin')).commissionUsd,16.88);
  await command('supplier',{id,action:'cancel',reason:'End test'});
});

it('delivery point is private, validated and bound to direct order retries', async () => {
  const listing = db.collection('serviceProviders').doc();
  await listing.set({
    id: listing.id, ownerId: users.supplier.uid, approvalStatus: 'approved', destinationId: 'phuket',
    name: 'QA bouquet', category: 'household', offerType: 'bouquet', priceAmount: 100,
  });
  const base = { ...input(), listingId: listing.id };
  const deliveryPoint = { lat: 7.888, lng: 98.333 };
  await call('buyer', '/create', base, 409);
  await call('buyer', '/create', { ...base, deliveryAddress: '   ' }, 409);
  await call('buyer', '/create', { ...base, deliveryPoint: { lat: 92, lng: 0 } }, 409);
  const id = await create({ ...base, deliveryPoint });
  const retry = await call('buyer', '/create', { ...base, deliveryPoint: { lng: 98.333, lat: 7.888 } });
  assert.deepEqual(retry, { id, duplicate: true });
  await call('buyer', '/create', { ...base, deliveryPoint: { ...deliveryPoint, lng: 98.32 } }, 409);
  await call('buyer', '/create', { ...base, deliveryPoint, deliveryAddress: 'Another hotel' }, 409);
  for (const role of ['buyer', 'supplier', 'admin'] as const) {
    const row = await order(id, role);
    assert.deepEqual(row.deliveryPoint, deliveryPoint);
    assert.equal(row.notes, base.notes);
  }
  assert.equal((await list('other','buyer')).some(r => r.id === id), false);
  assert.equal((await list('other','supplier')).some(r => r.id === id), false);
  const addressOnly = await create({ ...input(), listingId: listing.id, deliveryAddress: ' QA hotel ' });
  assert.equal((await order(addressOnly, 'supplier')).deliveryAddress, 'QA hotel');
});

it('only an administrator can bind vehicle calendars and cancellation reopens the other agency', async () => {
  const members = await Promise.all(['supplier','other'].map(async actor=>{
    const ref=db.collection('charters').doc(), ownerId=users[actor as Actor].uid;
    await ref.create({ownerId,approvalStatus:'approved',destinationId:'phuket',category:'car',title:'Demo car',pricePerDay:100,pricePerWeek:600,capacity:5});
    await db.doc('paymentPolicies/charters/items/'+ref.id).set({ownerId,recipient:'supplier'});
    return {source:'charters',listingId:ref.id};
  }));
  const body={kind:'vehicle' as const,assetId:crypto.randomUUID(),members};
  await call('guest','/calendar',body,401);
  await call('supplier','/calendar',body,403);
  await call('admin','/calendar',body);
  const lookup={kind:body.kind,assetId:body.assetId,action:'lookup' as const};
  await call('supplier','/calendar',lookup,403);
  assert.deepEqual((await call('admin','/calendar',lookup)).members,members);
  const item=(index:number):DirectInput=>({...input(),source:'charters',listingId:members[index].listingId,durationUnit:'days'});
  const {id}=await call('buyer','/create',item(0));
  await call('buyer','/create',item(1),409);
  await command('buyer',{id,action:'cancel',reason:'Changed plans'});
  await call('buyer','/create',item(1));
});

for (const [source, kind, incidentKind] of [
  ['charters','yacht','weather'], ['charters','car','damage'],
  ['mobility','bike','insurance'], ['stays','home','guest'],
] as const) {
  it('84 incident '+kind, async () => {
    const listing = db.collection(source === 'mobility' ? 'catalogOfferings' : source).doc();
    const ownerId = users.supplier.uid;
    const category = db.collection('catalogVerticals').doc();
    if (source === 'mobility') await category.create({id:category.id,isActive:true,group:'mobility',commissionRate:0.1});
    await listing.create({id:listing.id,ownerId,approvalStatus:'approved',destinationId:'phuket',title:'Synthetic '+kind,
      ...(source === 'stays' ? {pricePerNight:100,pricePerMonth:1000} : source === 'charters'
        ? {category:kind,pricePerDay:100,pricePerWeek:600,capacity:4}
        : {verticalId:category.id,subcategory:'bike',pricingUnit:'per_day',priceAmount:100,capacity:1,managedByInHouseTeam:false})});
    await db.doc('paymentPolicies/'+source+'/items/'+listing.id).set({ownerId,recipient:'supplier'});
    const id = await create({...input(),source,listingId:listing.id,durationUnit:'days'});
    await command('supplier',{id,action:'accept',depositUsd:25});
    await command('buyer',{id,action:'agreeDeposit',depositUsd:25});
    await command('supplier',{id,action:'receive',amountUsd:125,reference:'paid84'+kind});
    const incidentId = crypto.randomUUID();
    const incident: DirectCommand = {id,action:'incident',incidentId,incidentKind,reason:'Review '+kind};
    const reporter = kind === 'home' ? 'buyer' : 'supplier';
    await command('other',incident,403);
    await command(reporter,{...incident,incidentKind:kind === 'home' ? 'weather' : 'guest'},400);
    await command(reporter,incident);
    await command(reporter,incident);
    const booking = db.doc('bookings/'+id);
    assert.equal((await booking.get()).get('directDispute'),true);
    await command('supplier',{id,action:'complete'},409);
    await command('admin',{id,action:'resolve',reason:'Incorrect case',incidentId:crypto.randomUUID()},409);
    const refund: DirectCommand = {id,action:'refund',incidentId,amountUsd:125,reference:'refund84'+kind};
    await command('admin',{...refund,amountUsd:100},409);
    await command('admin',refund);
    await command('admin',refund);
    await command(reporter,incident);
    assert.equal((await booking.get()).get('directDispute'),false);
    const row = await db.doc('directOrders/'+id).get();
    assert.equal(row.get('status'),'refunded');
    assert.equal(row.get('refundedTotalUsd'),125);
    assert.equal(row.get('collectedUsd'),0);
    assert.equal((await row.ref.collection('incidents').doc(incidentId).get()).get('outcome'),'refund');
  });
}

it('84 incident weather requires consent, free dates and unchanged price', async () => {
  const listing = db.collection('charters').doc();
  const ownerId = users.supplier.uid;
  await listing.create({id:listing.id,ownerId,approvalStatus:'approved',destinationId:'phuket',title:'Synthetic yacht',
    category:'yacht',pricePerDay:100,pricePerWeek:600,capacity:4});
  await db.doc('paymentPolicies/charters/items/'+listing.id).set({ownerId,recipient:'supplier'});
  const payload: DirectInput = {...input(),source:'charters',listingId:listing.id,durationUnit:'days'};
  const id = await create(payload);
  const proposedDate = new Date(Date.parse(date)+7*86400000).toISOString().slice(0,10);
  const conflict = await create({...payload,requestId:crypto.randomUUID(),date:proposedDate});
  await command('supplier',{id,action:'accept',depositUsd:0});
  const incidentId = crypto.randomUUID();
  const reason = 'Unsafe weather';
  await command('supplier',{id,action:'incident',incidentKind:'weather',incidentId,proposedDate,reason});
  const move: DirectCommand = {id,action:'reschedule',incidentId,proposedDate};
  await command('supplier',move,403);
  await command('buyer',move,409);
  await command('buyer',{id:conflict,action:'cancel',reason});
  await listing.update({pricePerDay:101});
  await command('buyer',move,409);
  const booking = db.doc('bookings/'+id);
  assert.equal((await booking.get()).get('checkInDate'),date);
  await listing.update({pricePerDay:100});
  await command('buyer',move);
  await command('buyer',move);
  assert.equal((await booking.get()).get('checkInDate'),proposedDate);
  const locks = await db.collection('inventoryLocks').where('bookingId','==',id).get();
  assert.deepEqual(locks.docs.map(d=>d.get('slot')),[proposedDate]);
  assert.deepEqual(await call('buyer','/create',payload),{id,duplicate:true});
  const reopened: DirectCommand = {id,action:'incident',incidentKind:'weather',incidentId:crypto.randomUUID(),reason};
  await command('supplier',reopened);
  await command('admin',{id,action:'resolve',incidentId:reopened.incidentId,reason:'Safe again'});
  await command('supplier',{...reopened,incidentId:crypto.randomUUID()});
  const latest = (await db.doc('directOrders/'+id).get()).get('incident.id');
  await command('admin',{id,action:'cancel',incidentId:latest,reason});
  assert.equal((await booking.get()).get('status'),'cancelled');
});

async function rental86(category:'car'|'yacht') {
 const listing=db.collection('charters').doc(),ownerId=users.supplier.uid;
 await listing.create({id:listing.id,ownerId,approvalStatus:'approved',destinationId:'phuket',title:'Synthetic '+category,
 category,pricePerDay:100,pricePerWeek:600,capacity:4});
 await db.doc('paymentPolicies/charters/items/'+listing.id).set({ownerId,recipient:'supplier'});
 const id=await create({...input(),source:'charters',listingId:listing.id,durationUnit:'days'});
 await command('supplier',{id,action:'accept',depositUsd:category==='car'?25:0});
 return id;
}
it('86 vehicle inspection requires two parties, protects images and gates deposit and completion', async()=>{
 const id=await rental86('car');
 const inspection={km:10,fuel:80,condition:'No damage',pixels:Buffer.alloc(230400,1).toString('base64')};
 const pickup: DirectCommand={id,action:'inspect',stage:'pickup',inspection};
 const deposit:DirectCommand={id,action:'returnDeposit',amountUsd:25,reference:'return86'};
 await command('supplier',pickup,409);
 await command('buyer',{id,action:'agreeDeposit',depositUsd:25});
 await command('supplier',{id,action:'receive',amountUsd:125,reference:'paid86'});
 await command('buyer',pickup,403);
 await command('supplier',{...pickup,inspection:{...inspection,pixels:'bad'}},400);
 await command('supplier',pickup);
 await command('supplier',pickup);
 await command('supplier',{...pickup,inspection:{...inspection,km:20}},409);
 const hash=(await order(id)).pickup!.photoHash;
 const request:DirectCommand={id,action:'signInspection',stage:'pickup',photoHash:hash};
 await call('other','/photo',request,403);
 assert.equal((await call('buyer','/photo',request)).pixels,inspection.pixels);
 await command('buyer',{...request,photoHash:'changed'},409);
 await command('supplier',request,403);
 await command('supplier',deposit,409);
 await command('buyer',request);
 await command('supplier',{...pickup,stage:'dropoff'},409);
 const drop:DirectCommand={...pickup,stage:'dropoff',inspection:{...inspection,km:25,pixels:Buffer.alloc(230400,2).toString('base64')}};
 await command('supplier',drop);
 await command('supplier',{id,action:'complete'},409);
 await command('buyer',{...request,stage:'dropoff',photoHash:(await order(id)).dropoff!.photoHash});
 await command('supplier',deposit);
 await command('supplier',{id,action:'complete'});
 await command('buyer',{id,action:'approve'});
 assert.equal((await db.doc('bookings/'+id).get()).get('inspectionSigned'),true);
});
it('86 yacht crew assignments prevent conflicts across vessels and release on cancellation', async()=>{
 const id=await rental86('yacht'), other=await rental86('yacht');
 const crew={codes:['CAP1','DECK1'],date,version:0};
 const assign:DirectCommand={id,action:'crew',crew};
 await command('buyer',assign,403);
 await command('supplier',{...assign,crew:{...crew,codes:['CAP1','CAP1']}},400);
 await command('supplier',assign);
 await command('supplier',{...assign,crew:{...crew,codes:[]}},409);
 await command('supplier',{...assign,id:other},409);
 await command('buyer',{id,action:'cancel',reason:'Cannot sail'});
 await command('supplier',{...assign,id:other});
 assert.equal((await db.doc('bookings/'+other).get()).get('crewCount'),2);
});

it('87 unpaid yacht price amendment is bilateral, repriced and evidenced independently',async()=>{
  const listing=db.collection('charters').doc(), ownerId=users.supplier.uid;
  await listing.create({id:listing.id,ownerId,approvalStatus:'approved',destinationId:'phuket',title:'Synthetic yacht',category:'yacht',pricePerDay:100,pricePerWeek:600,capacity:4});
  await db.doc('paymentPolicies/charters/items/'+listing.id).set({ownerId,recipient:'supplier'});
  const input87:DirectInput={...input(),source:'charters',listingId:listing.id,durationUnit:'days'};
  const id=await create(input87);
  await command('supplier',{id,action:'accept',depositUsd:0});
  await listing.update({pricePerDay:120});
  const proposedDate=new Date(Date.parse(date)+86400000*2).toISOString().slice(0,10);
  const move:DirectCommand={id,action:'incident',incidentKind:'weather',incidentId:crypto.randomUUID(),proposedDate,proposedUsd:120,reason:'Storm warning'};
  await command('supplier',{...move,proposedUsd:130},409);
  await command('supplier',move);
  const consent:DirectCommand={...move,action:'reschedule'};
  await command('buyer',{...consent,proposedUsd:undefined},409);
  await listing.update({pricePerDay:121});
  await command('buyer',consent,409);
  await listing.update({pricePerDay:120});
  await command('buyer',consent);
  await command('buyer',consent);
  assert.equal((await order(id)).amountUsd,120);
  assert.equal((await db.doc('bookings/'+id).get()).get('totalAmount'),120);
  assert.equal((await call('buyer','/create',input87)).duplicate,true);
  await command('supplier',{id,action:'receive',amountUsd:100,reference:'oldprice87'},409);
  await command('supplier',{id,action:'receive',amountUsd:120,reference:'newprice87'});
  await command('supplier',{...move,incidentId:crypto.randomUUID(),proposedDate:new Date(Date.parse(date)+86400000*7).toISOString().slice(0,10)},409);
  await command('supplier',{id,action:'complete'});
  await command('buyer',{id,action:'approve'});
  const {businessReport}=await import('../server/businessReport');
  const review=async()=>(await businessReport(db,'phuket')).rows.find(r=>r.id===id)?.review;
  assert.equal(await review(),false);
  await db.doc('auditLog/amend_'+id+'_'+move.incidentId).update({amountUsd:115});
  assert.equal(await review(),true);
});

for (const choice of ['acceptDeduction','declineDeduction'] as const) it('87 vehicle '+choice+' is bilateral and reconciled',async()=>{
  const id=await rental86('car');
  await command('buyer',{id,action:'agreeDeposit',depositUsd:25});
  await command('supplier',{id,action:'receive',amountUsd:125,reference:'paid87'+choice});
  const claim:DirectCommand={id,action:'proposeDeduction',deductionCents:505,reason:'Repair invoice ABC-123'};
  await command('supplier',claim,409);
  for(const stage of ['pickup','dropoff'] as const){
    const inspection={km:15,fuel:70,condition:'Door scratch',pixels:Buffer.alloc(230400,stage==='pickup'?1:2).toString('base64')};
    await command('supplier',{id,action:'inspect',stage,inspection});
    await command('buyer',{id,action:'signInspection',stage,photoHash:(await order(id))[stage]!.photoHash});
  }
  await command('supplier',{...claim,deductionCents:2500},400);
  await command('supplier',claim);
  const payment:DirectCommand={id,action:'returnDeposit',amountUsd:choice==='acceptDeduction'?19.95:25,reference:'cash87'+choice};
  await command('supplier',payment,409);
  await command('supplier',{...claim,action:choice},403);
  await command('buyer',{...claim,action:choice,deductionCents:510},409);
  await command('buyer',{...claim,action:choice});
  await command('buyer',{...claim,action:choice});
  await command('supplier',{...payment,amountUsd:19.94},409);
  await command('supplier',payment);
  const raw=async()=> (await db.doc('directOrders/'+id).get()).data() as DirectOrder;
  assert.equal(directTotals([await raw()]).depositReturned,Math.round(payment.amountUsd!*100));
  if(choice==='acceptDeduction'){
    assert.equal(directTotals([await raw()]).depositRetained,505);
    await command('admin',{id,action:'refund',amountUsd:100,reference:'restore87'},409);
    await command('admin',{id,action:'refund',amountUsd:105.05,reference:'restore87'});
    assert.equal(directTotals([await raw()]).depositRetained,0);
    assert.equal(directTotals([await raw()]).depositReturned,2500);
  } else {
    await command('supplier',{id,action:'complete'});
    await command('buyer',{id,action:'approve'});
    assert.equal(directTotals([await raw()]).volume,10000);
  }
});

it('legacy vehicle providers and service-category bikes cannot be charged as a generic visit',async()=>{
  for(const source of ['serviceProviders','catalogOfferings'] as const){
    const doc=db.collection(source).doc();
    const active=db.collection('catalogVerticals').doc();
    if(source==='catalogOfferings')await active.create({id:active.id,group:'services',isActive:true,commissionRate:0.15});
    await doc.create({id:doc.id,ownerId:users.supplier.uid,approvalStatus:'approved',priceAmount:100,destinationId:'phuket',
      ...(source==='serviceProviders'?{name:'Rental',category:'auto_rental'}:
        {title:'Bike',verticalId:active.id,subcategory:'Scooter rental',pricingUnit:'per_day',capacity:5,managedByInHouseTeam:false})});
    try{
      await call('buyer','/create',{...input(),source,listingId:doc.id},409);
      assert.equal((await db.collection('directOrders').where('listingId','==',doc.id).get()).size,0);
    }finally{await doc.delete();if(source==='catalogOfferings')await active.delete()}
  }
})
