import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getApps, deleteApp } from 'firebase-admin/app';
import { initLedger, ledgerDb } from '../server/ledger';
import { writeContract } from '../server/businessContracts';
import {
  contractSources,
  periodStatus,
  type ContractDraft,
  type AssetSource,
} from '../src/domain/businessContracts';
assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/);
process.env.LEDGER_PROJECT_ID = 'demo-contracts81';
assert.ok(initLedger());
const db = ledgerDb()!;
const boss = { uid: randomUUID() },
  assetId = randomUUID(),
  ownerId = randomUUID(),
  partnerId = randomUUID();
const save = (draft: ContractDraft) =>
  writeContract(db, boss, {
    action: 'save',
    draft,
    reason: 'Изменились условия',
  });
function create(source: AssetSource = 'stays'): ContractDraft {
  return {
    assetId,
    assetSource: source,
    id: randomUUID(),
    partnerId,
    mode: 'managed',
    destinationId: 'phuket',
    counterparty: 'Synthetic',
    reference: 'test',
    start: '2027-01-01',
    end: '2027-12-31',
    terms: 'Owner mandate',
    rateBps: 1000,
    revision: 0,
  };
}
before(async () => {
  const b = db.batch();
  b.set(db.doc('admins/' + boss.uid), { active: true });
  b.set(db.doc('partnerAccounts/' + partnerId), {
    status: 'approved',
    userId: ownerId,
    destinationId: 'phuket',
  });
  for (const source of Object.keys(contractSources))
    b.set(db.doc(source + '/' + assetId), {
      title: 'Synthetic',
      destinationId: 'phuket',
      ownerId,
      partnerId,
    });
  await b.commit();
});
after(async () => {
  await Promise.all(getApps().map((app) => deleteApp(app)));
});
test('one overlapping interval wins, adjacent periods and immutable history', async () => {
  const a = create(),
    b = create();
  const writes = await Promise.allSettled([save(a), save(b)]);
  assert.equal(writes.filter((w) => w.status === 'fulfilled').length, 1);
  const winner = writes[0].status === 'fulfilled' ? a : b;
  await assert.rejects(
    save({ ...create(), start: '2027-12-31', end: '2028-12-31' }),
    /уже есть/,
  );
  const second = await save({
    ...create(),
    start: '2028-01-01',
    end: '2028-12-31',
  });
  assert.equal(periodStatus(second, '2027-12-31'), 'Ещё не действует');
  const updated = await save({ ...winner, revision: 1, rateBps: 2000 });
  assert.equal(updated.revision, 2);
  await assert.rejects(save({ ...winner, revision: 1 }), /изменилась/);
  const revoked = await writeContract(db, boss, {
    action: 'void',
    draft: { ...winner, revision: 2 },
    reason: 'test',
  });
  assert.equal(revoked.state, 'void');
  assert.equal(revoked.rateBps, 2000);
  const versions = await db
    .collection('businessContracts/' + winner.id + '/versions')
    .get();
  assert.deepEqual(
    versions.docs.map((d) => d.get('rateBps')),
    [1000, 2000, 2000],
  );
  assert.equal((await save(create())).revision, 1);
});
test('all listing sources, owner and partner verified, no routing changes', async () => {
  for (const source of Object.keys(contractSources) as AssetSource[]) {
    if (source === 'stays') continue;
    const record = await save(create(source));
    assert.equal(record.ownerId, ownerId);
    assert.equal(
      (await db.doc(source + '/' + assetId).get()).get('commissionOverridePct'),
      undefined,
    );
  }
});
test('regular user, invalid amounts, invalid dates, forged references and destination rejected', async () => {
  const draft = create();
  await assert.rejects(
    writeContract(db, { uid: ownerId }, { action: 'save', draft }),
    /прав/,
  );
  for (const patch of [
    { rateBps: -1 },
    { rateBps: 10001 },
    { start: '2027-02-30' },
    { destinationId: 'other' },
    { partnerId: 'fake' },
    { assetId: 'invalid' },
    { assetSource: 'admins' },
    { terms: '' },
    { unexpected: true },
  ]) {
    await assert.rejects(save({ ...draft, ...patch } as ContractDraft));
  }
});
